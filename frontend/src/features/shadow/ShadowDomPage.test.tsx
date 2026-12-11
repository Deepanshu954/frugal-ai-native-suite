import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/test/testUtils';
import { ShadowDomPage } from './ShadowDomPage';

describe('ShadowDomPage', () => {
  it('mounts nested open -> closed -> open Shadow DOM and updates aria-live status on deep button click', async () => {
    const capturedShadowRoots = new Map<Element, ShadowRoot>();
    const originalAttachShadow = Element.prototype.attachShadow;
    const attachSpy = vi
      .spyOn(Element.prototype, 'attachShadow')
      .mockImplementation(function (this: Element, init: ShadowRootInit) {
        const root = originalAttachShadow.call(this, init);
        capturedShadowRoots.set(this, root);
        return root;
      });

    const user = userEvent.setup();

    try {
      renderWithProviders(<ShadowDomPage />);

      const host = screen.getByTestId('shadow-portal-host');
      const enterprisePortal = host.querySelector('enterprise-portal');
      expect(enterprisePortal).not.toBeNull();
      expect(enterprisePortal?.shadowRoot).not.toBeNull();

      const paymentTerminal = enterprisePortal?.shadowRoot?.querySelector('payment-terminal');
      expect(paymentTerminal).not.toBeNull();
      // Closed shadow root must NOT be exposed via element.shadowRoot
      expect(paymentTerminal?.shadowRoot).toBeNull();
      expect(paymentTerminal?.className).toMatch(/^obfuscated_[0-9a-f]{8}$/);

      const closedRoot = paymentTerminal ? capturedShadowRoots.get(paymentTerminal) : undefined;
      expect(closedRoot).toBeDefined();

      const securitySandbox = closedRoot?.querySelector('security-sandbox#iframe-sandbox-wrapper');
      expect(securitySandbox).not.toBeNull();
      expect(securitySandbox?.shadowRoot).not.toBeNull();

      const deepButton = securitySandbox?.shadowRoot?.querySelector(
        'button.trigger-finalize',
      ) as HTMLButtonElement | null;
      expect(deepButton).not.toBeNull();
      expect(deepButton).toHaveAttribute('data-qa-state', 'unlocked-token');
      expect(deepButton).toHaveAttribute('aria-label', 'Authorize Ledger Funds');

      const statusBanner = screen.getByRole('status');
      expect(statusBanner).toHaveAttribute('aria-live', 'polite');
      expect(statusBanner).toHaveTextContent(/Awaiting Ledger Authorization/i);

      if (!deepButton) {
        throw new Error('Expected deep trigger-finalize button');
      }
      await user.click(deepButton);

      expect(deepButton).toHaveAttribute('data-qa-state', 'authorized');
      expect(statusBanner).toHaveTextContent('Ledger Authorization Dispatched');
      expect(screen.getByTestId('qa-state-badge')).toHaveTextContent(
        'data-qa-state="authorized"',
      );

      // Regenerating boundary creates a fresh obfuscated_<hex> class and resets state
      const initialClass = paymentTerminal?.className;
      await user.click(
        screen.getByRole('button', { name: /Regenerate Obfuscated Boundary/i }),
      );

      const newPortal = host.querySelector('enterprise-portal');
      const newTerminal = newPortal?.shadowRoot?.querySelector('payment-terminal');
      expect(newTerminal?.className).toMatch(/^obfuscated_[0-9a-f]{8}$/);
      expect(newTerminal?.className).not.toBe(initialClass);
      expect(statusBanner).toHaveTextContent(/Awaiting Ledger Authorization/i);
    } finally {
      attachSpy.mockRestore();
    }
  });
});
