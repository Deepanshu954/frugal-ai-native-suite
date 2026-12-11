package com.frugal.automation;

/**
 * Provides resilient JavaScript Shadow DOM piercing (capturing both open and closed roots)
 * and the Accessibility-Tree-only Chain-of-Thought LLM system prompt.
 */
public final class ShadowDomPiercer {

    private ShadowDomPiercer() {}

    /**
     * Injected prior to document script execution to retain weak references to closed shadow roots.
     */
    public static final String ATTACH_SHADOW_HOOK_SCRIPT = """
            (() => {
              const closedRoots = new WeakMap();
              const originalAttach = Element.prototype.attachShadow;
              Element.prototype.attachShadow = function(init) {
                const root = originalAttach.call(this, init);
                if (init && init.mode === 'closed') {
                  closedRoots.set(this, root);
                }
                return root;
              };
              window.__getAnyShadowRoot = (el) => el ? (el.shadowRoot || closedRoots.get(el) || null) : null;
              window.__deepFindByRoleAndState = (hostRoot, role, qaState) => {
                const queue = [hostRoot];
                while (queue.length > 0) {
                  const node = queue.shift();
                  if (!node) continue;
                  if (node.nodeType === 1) {
                    const r = node.getAttribute('role') || (node.tagName === 'BUTTON' ? 'button' : null);
                    const s = node.getAttribute('data-qa-state');
                    if (r === role && (!qaState || s === qaState)) {
                      return node;
                    }
                    const sr = window.__getAnyShadowRoot(node);
                    if (sr) queue.push(sr);
                  }
                  const children = node.children || [];
                  for (let i = 0; i < children.length; i++) {
                    queue.push(children[i]);
                  }
                }
                return null;
              };
            })();
            """;

    /**
     * Dense Chain-of-Thought System Prompt enforcing OS Accessibility Tree navigation only.
     */
    public static final String COT_ACCESSIBILITY_SYSTEM_PROMPT = """
            You are an OS Accessibility Tree Navigation Reasoner operating exclusively on serialized \
            platform accessibility graphs (nsIAccessible / UIA / AXTree nodes).

            HARD PROHIBITIONS:
            1. NEVER reference, emit, or infer HTML element IDs, CSS class names, tag selectors, \
               structural absolute XPaths, or raw visible text string literals.
            2. NEVER assume DOM parent-child containment across shadow boundaries.

            REASONING PROTOCOL (Chain-of-Thought):
            Step 1 [Root Discovery]: Anchor on the top-level landmark with `role="application"` or \
            `role="region"` exposing an active `aria-live` state descriptor (`polite` or `assertive`).
            Step 2 [Role & State Graph Traversal]: Walk child AXNodes strictly by `(role, stateFlags, \
            accessibleDescription, nestingDepth)` tuples. Identify interactive leaves where \
            `role="button"` and `states` includes `focusable` and `enabled` (excluding `disabled`/`busy`).
            Step 3 [Live Alert Verification]: After dispatching a semantic `AXPress` action on the \
            resolved node handle, re-sample the `aria-live` AXNode region and verify the state \
            transition signature via `stateChanges` and `accessibleValue` mutations.
            Output ONLY the deterministic AXNode path tuple array and expected post-action AXState.\
            """;
}
