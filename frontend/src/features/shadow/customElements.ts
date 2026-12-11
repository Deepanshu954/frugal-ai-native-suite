export const LEDGER_AUTHORIZED_EVENT = 'frugal:ledger-authorized';

export interface LedgerAuthorizedDetail {
  qaState: string;
  dispatchedAt: string;
}

/** Generates a randomized obfuscated class token per mount/reload, e.g. obfuscated_a3f89c12. */
export function generateObfuscatedClass(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(4);
    globalThis.crypto.getRandomValues(bytes);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `obfuscated_${hex}`;
  }
  const fallback = Math.floor(Math.random() * 0xffffffff)
    .toString(16)
    .padStart(8, '0');
  return `obfuscated_${fallback}`;
}

class SecuritySandboxElement extends HTMLElement {
  private openRoot: ShadowRoot;
  private rendered = false;

  constructor() {
    super();
    this.openRoot = this.shadowRoot ?? this.attachShadow({ mode: 'open' });
  }

  public connectedCallback(): void {
    if (this.rendered) {
      return;
    }
    this.rendered = true;

    const style = document.createElement('style');
    style.textContent = `
      :host {
        display: block;
      }
      .sandbox-panel {
        display: flex;
        flex-direction: column;
        gap: 12px;
        border-radius: 8px;
        border: 1px solid #cbd5e1;
        background: #ffffff;
        padding: 16px;
      }
      .sandbox-title {
        margin: 0;
        font-family: ui-monospace, SFMono-Regular, monospace;
        font-size: 12px;
        color: #475569;
      }
      .trigger-finalize {
        align-self: flex-start;
        cursor: pointer;
        border: 1px solid #0f172a;
        border-radius: 6px;
        background: #0f172a;
        color: #ffffff;
        padding: 10px 18px;
        font-family: Inter, ui-sans-serif, system-ui, sans-serif;
        font-size: 14px;
        font-weight: 600;
        transition: background-color 120ms ease;
      }
      .trigger-finalize:hover {
        background: #1e293b;
      }
      .trigger-finalize:focus-visible {
        outline: 2px solid #2563eb;
        outline-offset: 2px;
      }
      .trigger-finalize[data-qa-state="authorized"] {
        border-color: #059669;
        background: #059669;
      }
    `;

    const panel = document.createElement('div');
    panel.className = 'sandbox-panel';

    const label = document.createElement('p');
    label.className = 'sandbox-title';
    label.textContent = 'security-sandbox#iframe-sandbox-wrapper (open shadowRoot)';

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'trigger-finalize';
    button.setAttribute('data-qa-state', 'unlocked-token');
    button.setAttribute('role', 'button');
    button.setAttribute('aria-label', 'Authorize Ledger Funds');
    button.textContent = 'Authorize Ledger Funds';

    button.addEventListener('click', () => {
      button.setAttribute('data-qa-state', 'authorized');
      const detail: LedgerAuthorizedDetail = {
        qaState: 'authorized',
        dispatchedAt: new Date().toISOString(),
      };
      button.dispatchEvent(
        new CustomEvent<LedgerAuthorizedDetail>(LEDGER_AUTHORIZED_EVENT, {
          bubbles: true,
          composed: true,
          detail,
        }),
      );
    });

    panel.append(label, button);
    this.openRoot.append(style, panel);
  }
}

class PaymentTerminalElement extends HTMLElement {
  readonly #closedRoot: ShadowRoot;
  private rendered = false;

  constructor() {
    super();
    // Strictly closed mode so element.shadowRoot === null externally
    this.#closedRoot = this.attachShadow({ mode: 'closed' });
  }

  public connectedCallback(): void {
    if (this.rendered) {
      return;
    }
    this.rendered = true;

    const style = document.createElement('style');
    style.textContent = `
      :host {
        display: block;
      }
      .vault-boundary {
        border-radius: 10px;
        border: 2px dashed #dc2626;
        background: #fef2f2;
        padding: 16px;
      }
      .vault-header {
        margin: 0 0 12px 0;
        font-family: ui-monospace, SFMono-Regular, monospace;
        font-size: 12px;
        font-weight: 600;
        color: #991b1b;
      }
    `;

    const vault = document.createElement('div');
    vault.className = 'vault-boundary';

    const heading = document.createElement('p');
    heading.className = 'vault-header';
    heading.textContent = `payment-terminal.${this.className || 'obfuscated'} (#shadow-root closed)`;

    const sandbox = document.createElement('security-sandbox');
    sandbox.id = 'iframe-sandbox-wrapper';

    vault.append(heading, sandbox);
    this.#closedRoot.append(style, vault);
  }
}

class EnterprisePortalElement extends HTMLElement {
  private openRoot: ShadowRoot;

  constructor() {
    super();
    this.openRoot = this.shadowRoot ?? this.attachShadow({ mode: 'open' });
  }

  public connectedCallback(): void {
    this.renderTree();
  }

  public renderTree(): void {
    this.openRoot.innerHTML = '';

    const obfClass = this.getAttribute('data-obfuscated-class') || generateObfuscatedClass();

    const style = document.createElement('style');
    style.textContent = `
      :host {
        display: block;
      }
      .portal-shell {
        border-radius: 12px;
        border: 1px solid #cbd5e1;
        background: #f8fafc;
        padding: 20px;
      }
      .portal-header {
        margin: 0 0 12px 0;
        font-family: ui-monospace, SFMono-Regular, monospace;
        font-size: 12px;
        font-weight: 600;
        color: #0f172a;
      }
    `;

    const shell = document.createElement('div');
    shell.className = 'portal-shell';

    const heading = document.createElement('p');
    heading.className = 'portal-header';
    heading.textContent = 'enterprise-portal (#shadow-root open)';

    const terminal = document.createElement('payment-terminal');
    terminal.className = obfClass;

    shell.append(heading, terminal);
    this.openRoot.append(style, shell);
  }
}

/** Registers the Q3 nested Shadow DOM custom elements idempotently. */
export function registerShadowDomElements(): void {
  if (typeof customElements === 'undefined') {
    return;
  }
  if (!customElements.get('security-sandbox')) {
    customElements.define('security-sandbox', SecuritySandboxElement);
  }
  if (!customElements.get('payment-terminal')) {
    customElements.define('payment-terminal', PaymentTerminalElement);
  }
  if (!customElements.get('enterprise-portal')) {
    customElements.define('enterprise-portal', EnterprisePortalElement);
  }
}
