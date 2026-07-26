# Kaltsit Companion MVP Implementation Plan

**Goal:** Deliver a runnable Windows Electron companion with sprite fallback, versioned bond storage, Live2D import boundary and Hermes event bridge.

## Tasks

1. Initialize npm workspace with Electron, Vitest, ws and security defaults.
2. Write protocol schema tests and bond migration tests first.
3. Implement atomic JSON store and 0–1000 bond core.
4. Build transparent always-on-top BrowserWindow, tray and constrained preload API.
5. Implement `PetRenderer`, `SpriteRenderer` and PetController.
6. Copy existing runtime sprite assets without repository screenshots.
7. Implement loopback WebSocket server, token descriptor and event dedupe.
8. Add Hermes Adapter plugin that forwards normalized event types only.
9. Add Live2D directory/ZIP validator and model library UI.
10. Integrate PixiJS 6.x + `pixi-live2d-display/cubism4` behind dynamic loading; fall back when Core/model is unavailable.
11. Run unit tests, Electron smoke launch, screenshot and process-lifecycle tests.
12. Package a Windows development build and document import/bridge setup.

## Verification commands

```bash
npm test
npm run lint
npm run smoke
npm run dev
```

## Key risks

- Cubism Core redistribution license: do not bundle until terms are confirmed.
- Transparent Electron GPU behavior: avoid full-window blur/scale and validate on 200% DPI.
- Renderer CSP/WebSocket limits in Hermes: run a minimal adapter spike before full integration.
- AGPL contamination: do not copy Alife source; implement protocol and process split independently.
