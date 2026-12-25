# Canvas, Replay and Shadow DOM Test Suite

Three hard-to-test web problems, each with a small app that shows the problem and Java tests that solve it.

| Problem | The app | The test |
| --- | --- | --- |
| **Race on a canvas:** a button drawn on a canvas only works after a WebSocket message | [`modules/canvas`](backend/src/main/java/com/frugal/testbed/modules/canvas) | Watches the button's color instead of waiting a fixed time, then hovers, drags and clicks: [`Q1CanvasRaceAutomationTest`](automation-java/src/test/java/com/frugal/automation/Q1CanvasRaceAutomationTest.java) |
| **Replayed requests:** a signed payment request is sent twice | [`modules/replay`](backend/src/main/java/com/frugal/testbed/modules/replay) | Signs with HMAC-SHA512, sends again and expects `409`: [`Q2CryptographicReplayTest`](automation-java/src/test/java/com/frugal/automation/Q2CryptographicReplayTest.java) |
| **Closed shadow DOM:** the button is hidden from normal page scripts | [`features/shadow`](frontend/src/features/shadow) | Finds it through Chrome's accessibility tree: [`Q3ShadowDomAccessibilityTest`](automation-java/src/test/java/com/frugal/automation/Q3ShadowDomAccessibilityTest.java) |

## How it is built

```mermaid
flowchart LR
    T["Java tests<br/>Playwright, RestAssured"] --> F["React 19 page"]
    T --> B["Spring Boot 3.5"]
    F -->|"REST, WebSocket"| B
    B --> D[("H2, Flyway")]
```

## Run it

```bash
docker compose up --build -d
```

The page is at <http://localhost:3000>, the API documentation at <http://localhost:8080/swagger-ui.html>.

## Tests

```bash
cd backend && mvn test
cd frontend && npm ci && npm test
cd automation-java && mvn test -Dbackend.url=http://localhost:8080 -Dfrontend.url=http://localhost:3000   # needs the running app
```

More: [API reference](docs/API.md) · [Changelog](CHANGELOG.md) · [MIT license](LICENSE)
