package com.frugal.automation;

import static org.assertj.core.api.Assertions.assertThat;

import com.microsoft.playwright.Browser;
import com.microsoft.playwright.BrowserContext;
import com.microsoft.playwright.BrowserType;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.Playwright;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * Full-stack Chromium UI verification across all 4 lazy-loaded SPA routes
 * against the deployed frontend/backend stack: verifies Actuator status, live WebSocket proxy,
 * ErrorBoundary recovery, Replay Challenge creation, layout bounds, and zero uncaught page errors.
 */
class UiRoutesAndConsoleVerificationTest {

    private static final String FRONTEND_URL =
            System.getProperty("frontend.url", "http://localhost:5173");

    @Test
    @DisplayName("Full UI Smoke: Dashboard, Canvas ErrorBoundary, Replay Challenge & Shadow DOM render cleanly")
    void allUiRoutesRenderAndInteractWithoutUncaughtErrors() {
        try (Playwright pw = Playwright.create()) {
            Browser browser = pw.chromium().launch(
                    new BrowserType.LaunchOptions().setChannel("chrome").setHeadless(true));
            BrowserContext context = browser.newContext();
            Page page = context.newPage();

            List<String> uncaughtErrors = new ArrayList<>();
            List<String> serverFailures = new ArrayList<>();
            page.onPageError(err -> {
                if (err == null || !err.contains("Scientific notation state corruption")) {
                    uncaughtErrors.add(err);
                }
            });
            page.onResponse(res -> {
                if (res.status() >= 500) {
                    serverFailures.add(res.status() + " " + res.url());
                }
            });

            // 1. Dashboard Route (/)
            page.navigate(FRONTEND_URL + "/");
            page.getByTestId("actuator-status-badge").waitFor();
            assertThat(page.getByTestId("actuator-status-badge").innerText()).contains("STATUS: UP");
            assertNonZeroLayout(page);

            // 2. Canvas Route (/canvas) - live WS via proxy + ErrorBoundary + recovery
            page.getByRole(com.microsoft.playwright.options.AriaRole.LINK,
                    new Page.GetByRoleOptions().setName("Open Q1 Canvas Terminal")).click();
            page.getByText("WS: OPEN").waitFor();
            assertNonZeroLayout(page);

            page.getByRole(com.microsoft.playwright.options.AriaRole.BUTTON,
                    new Page.GetByRoleOptions().setName("Simulate Corrupted Frame (1e+7)")).click();
            page.getByTestId("canvas-exception-boundary").waitFor();
            assertThat(page.getByTestId("canvas-boundary-error-detail").innerText()).contains("1e+7");

            page.getByRole(com.microsoft.playwright.options.AriaRole.BUTTON,
                    new Page.GetByRoleOptions().setName("Reset Stream")).click();
            page.getByTestId("canvas-exception-boundary")
                    .waitFor(new com.microsoft.playwright.Locator.WaitForOptions()
                            .setState(com.microsoft.playwright.options.WaitForSelectorState.DETACHED));

            // 3. Replay Monitor Route (/replay) - initiate challenge & verify table
            page.navigate(FRONTEND_URL + "/replay");
            page.getByTestId("replay-audit-table").waitFor();
            assertNonZeroLayout(page);

            page.getByRole(com.microsoft.playwright.options.AriaRole.BUTTON,
                    new Page.GetByRoleOptions().setName("Initiate POST Challenge")).click();
            page.getByTestId("latest-challenge-card").waitFor();
            assertThat(page.getByTestId("latest-challenge-card").innerText()).contains("TX-");

            // 4. Shadow DOM Route (/shadow) - verify non-collapsed render
            page.navigate(FRONTEND_URL + "/shadow");
            page.waitForSelector("enterprise-portal");
            assertNonZeroLayout(page);

            assertThat(uncaughtErrors).isEmpty();
            assertThat(serverFailures).isEmpty();

            browser.close();
        }
    }

    private void assertNonZeroLayout(Page page) {
        Boolean validBox = (Boolean) page.evaluate("""
                () => {
                  const main = document.querySelector('main');
                  if (!main) return false;
                  const rect = main.getBoundingClientRect();
                  return rect.width > 300 && rect.height > 100;
                }
                """);
        assertThat(validBox).isTrue();
    }
}
