import { useQuery } from '@tanstack/react-query';
import { fetchActuatorHealth, type ActuatorHealthResponse } from '@/lib/api';

export const HEALTH_QUERY_KEY = ['actuator', 'health'] as const;

/** Polls Spring Boot Actuator health endpoint for live backend telemetry. */
export function useBackendHealth() {
  return useQuery<ActuatorHealthResponse>({
    queryKey: HEALTH_QUERY_KEY,
    queryFn: fetchActuatorHealth,
    refetchInterval: 10_000,
    retry: false,
  });
}
