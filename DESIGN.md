# Design System (`DESIGN.md`) — Frugal AI-Native Engineering Suite

## 1. Visual Theme & Aesthetic Direction
- **Theme**: Precision Engineering Workbench (High-contrast Light + Dark-ready slate surfaces, crisp telemetry badges, monospace diagnostics).
- **Color Tokens**:
  - Background: `#f8fafc` (Slate 50) / Surface: `#ffffff` / Border: `#e2e8f0`
  - Primary Accent: `#0f172a` (Slate 900) & `#2563eb` (Engineering Blue)
  - Canvas States: Loading `#64748b` (Slate 500) -> Active Target `#10b981` (Emerald 500) -> Alert/Replay Blocked `#ef4444` (Red 500)
  - Typography: Inter / system-ui sans for UI + JetBrains Mono / `ui-monospace` for HMAC hashes, coordinates, and nonces.
- **Accessibility**: WCAG AA contrast, visible `focus-visible` outlines, semantic landmarks (`header`, `nav`, `main`), `aria-live="polite"` status announcements.
