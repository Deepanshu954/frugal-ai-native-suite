# Redis Production Lua Scripts & Stampede Patterns

## 1. Atomic Token Bucket Rate Limiter (Lua)

Returns `{allowed (1|0), remaining_tokens, reset_ms}` atomically in a single Redis round-trip.

```lua
-- KEYS[1]: rate-limit key, e.g. "app:prod:rl:{userId}:orders"
-- ARGV[1]: capacity (max burst tokens)
-- ARGV[2]: refill_rate_per_ms (tokens / ms, e.g. 10 / 60000.0)
-- ARGV[3]: now_ms (epoch millis)
-- ARGV[4]: requested_tokens (usually 1)
-- ARGV[5]: ttl_ms (key expiration in ms)

local key = KEYS[1]
local capacity = tonumber(ARGV[1])
local refill_rate = tonumber(ARGV[2])
local now_ms = tonumber(ARGV[3])
local requested = tonumber(ARGV[4])
local ttl_ms = tonumber(ARGV[5])

local data = redis.call("HMGET", key, "tokens", "last_refill_ms")
local tokens = tonumber(data[1])
local last_refill = tonumber(data[2])

if tokens == nil or last_refill == nil then
  tokens = capacity
  last_refill = now_ms
else
  local elapsed = math.max(0, now_ms - last_refill)
  tokens = math.min(capacity, tokens + (elapsed * refill_rate))
  last_refill = now_ms
end

local allowed = 0
if tokens >= requested then
  tokens = tokens - requested
  allowed = 1
end

local missing = math.max(0, 1 - tokens)
local reset_ms = 0
if allowed == 0 and refill_rate > 0 then
  reset_ms = math.ceil(missing / refill_rate)
end

redis.call("HSET", key, "tokens", tostring(tokens), "last_refill_ms", tostring(last_refill))
redis.call("PEXPIRE", key, ttl_ms)

return { allowed, math.floor(tokens), reset_ms }
```

## 2. Safe Distributed Lock Release (Lua)

Prevents an expired lock holder from deleting another caller's lock:

```lua
-- KEYS[1]: lock key ("app:prod:lock:{resourceId}")
-- ARGV[1]: unique lock token (UUID)
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("DEL", KEYS[1])
end
return 0
```

## 3. Spring Boot Integration Sketch

```java
@Component
public class RedisTokenBucketLimiter {
  private final StringRedisTemplate redis;
  private final DefaultRedisScript<List> script;

  public RedisTokenBucketLimiter(StringRedisTemplate redis) {
    this.redis = redis;
    this.script = new DefaultRedisScript<>();
    this.script.setLocation(new ClassPathResource("redis/token_bucket.lua"));
    this.script.setResultType(List.class);
  }

  public RateLimitDecision check(String key, int capacity, double refillPerMs, Duration ttl) {
    List<?> res = redis.execute(
        script,
        List.of(key),
        String.valueOf(capacity),
        String.valueOf(refillPerMs),
        String.valueOf(System.currentTimeMillis()),
        "1",
        String.valueOf(ttl.toMillis()));
    boolean allowed = ((Number) res.get(0)).longValue() == 1L;
    long remaining = ((Number) res.get(1)).longValue();
    long resetMs = ((Number) res.get(2)).longValue();
    return new RateLimitDecision(allowed, remaining, resetMs);
  }

  public record RateLimitDecision(boolean allowed, long remaining, long resetMs) {}
}
```

## 4. Stampede & Negative Cache Flow

```java
public Optional<ProductDto> findCached(UUID id) {
  String key = "app:prod:product:" + id;
  String raw = redis.opsForValue().get(key);
  if (NULL_SENTINEL.equals(raw)) return Optional.empty();
  if (raw != null) return Optional.of(deserialize(raw));

  String lockKey = "app:prod:lock:product:" + id;
  String token = UUID.randomUUID().toString();
  boolean acquired = Boolean.TRUE.equals(
      redis.opsForValue().setIfAbsent(lockKey, token, Duration.ofSeconds(3)));
  if (!acquired) {
    sleepJittered(25, 60);
    return findCachedRetryOnce(id);
  }
  try {
    Optional<ProductDto> loaded = loadFromDb(id);
    if (loaded.isEmpty()) {
      redis.opsForValue().set(key, NULL_SENTINEL, Duration.ofSeconds(60));
    } else {
      redis.opsForValue().set(key, serialize(loaded.get()), jitteredTtl(Duration.ofMinutes(10)));
    }
    return loaded;
  } finally {
    releaseLock(lockKey, token);
  }
}
```
