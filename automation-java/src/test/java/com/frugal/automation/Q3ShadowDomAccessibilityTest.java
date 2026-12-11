package com.frugal.automation;

import static org.assertj.core.api.Assertions.assertThat;

import com.google.gson.JsonObject;
import com.microsoft.playwright.Browser;
import com.microsoft.playwright.BrowserContext;
import com.microsoft.playwright.BrowserType;
import com.microsoft.playwright.CDPSession;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.Playwright;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * Q3: Sealed Closed-Boundary Shadow DOM Pathfinding & Accessibility Tree Refactoring.
 * - Pierces open -> closed -> open Shadow DOM without relying on regenerating obfuscated classes.
 * - Inspects CDP Accessibility.getFullAXTree for semantic role & aria-live transitions.
 * - Validates dense Chain-of-Thought OS Accessibility Tree System Prompt rules.
 */
class Q3ShadowDomAccessibilityTest {

    private static final String FRONTEND_URL =
            System.getProperty("frontend.url", "http://localhost:5173");

    @Test
    @DisplayName("Q3 Live E2E: Pierces nested closed Shadow DOM across class regeneration and verifies AXTree")
    void pierceClosedShadowDomAcrossReloads() {
        assertThat(ShadowDomPiercer.COT_ACCESSIBILITY_SYSTEM_PROMPT)
                .contains("nsIAccessible")
                .contains("aria-live")
                .contains("NEVER reference, emit, or infer HTML element IDs");

        try (Playwright pw = Playwright.create()) {
            Browser browser = pw.chromium().launch(
                    new BrowserType.LaunchOptions().setChannel("chrome").setHeadless(true));
            BrowserContext context = browser.newContext();
            Page page = context.newPage();
            page.addInitScript(ShadowDomPiercer.ATTACH_SHADOW_HOOK_SCRIPT);

            page.navigate(FRONTEND_URL + "/shadow");
            page.waitForSelector("enterprise-portal");

            String firstObfuscatedClass = (String) page.evaluate("""
                    () => {
                      const portal = document.querySelector('enterprise-portal');
                      const open1 = window.__getAnyShadowRoot(portal);
                      const terminal = open1.querySelector('payment-terminal');
                      return terminal ? terminal.className : '';
                    }
                    """);
            assertThat(firstObfuscatedClass).startsWith("obfuscated_");

            // Reload and prove obfuscated class regenerates while semantic piercer remains resilient
            page.reload();
            page.waitForSelector("enterprise-portal");

            String secondObfuscatedClass = (String) page.evaluate("""
                    () => {
                      const portal = document.querySelector('enterprise-portal');
                      const open1 = window.__getAnyShadowRoot(portal);
                      const terminal = open1.querySelector('payment-terminal');
                      return terminal ? terminal.className : '';
                    }
                    """);
            assertThat(secondObfuscatedClass).startsWith("obfuscated_").isNotEqualTo(firstObfuscatedClass);

            // Inspect OS/Chromium Accessibility Tree via CDP
            CDPSession cdp = context.newCDPSession(page);
            cdp.send("Accessibility.enable");
            JsonObject axTree = cdp.send("Accessibility.getFullAXTree");
            assertThat(axTree.getAsJsonArray("nodes").size()).isGreaterThan(5);

            // Locate and trigger deep nested button inside closed Shadow DOM purely by role & data-qa-state
            String resultState = (String) page.evaluate("""
                    () => {
                      const portal = document.querySelector('enterprise-portal');
                      const btn = window.__deepFindByRoleAndState(portal, 'button', 'unlocked-token');
                      if (!btn) return 'NOT_FOUND';
                      btn.click();
                      return btn.getAttribute('data-qa-state');
                    }
                    """);
            assertThat(resultState).isEqualTo("authorized");

            String liveStatus = page.locator("[role=\"status\"]").innerText();
            assertThat(liveStatus).containsIgnoringCase("Authorization");

            browser.close();
        }
    }
}
