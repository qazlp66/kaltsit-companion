# AI Companion Core Implementation Report

Date: 2026-07-26
Plan: `.hermes/plans/2026-07-26_223000-ai-companion-core.md`
Design: `docs/specs/2026-07-26-ai-companion-core-design.md`

## Outcome

All 24 source-level tasks are implemented. The app now has one rule-owned companion core, Profile-isolated atomic stores, relationship/emotion/expression state, mode-safe prompt composition, partner-style proactive behavior, reunion continuity, shared events, gifts and autonomous return gifts, complete date lifecycle, anniversaries, timeline, bounded local life simulation, subjective journal generation with offline fallback, explicit reality-link permissions, and integrated Companion/Shared Space workbench views.

The implementation preserves the existing workbench, tool execution, voice, desktop-pet, mini-chat and RP flows. Shared Space is Phase A card space only; `roomLocation`, `activityPose`, and `ambientState` are inert projections reserved for a future room renderer.

## Plan completion

- Tasks 1–5: allowlisted Companion Event model, seven-dimensional relationship state, rule-only deltas, protected non-negative events, composite emotion/decay, atomic Companion Core Store, and one-time Bond/Timemap/Proactive migration with backups.
- Tasks 6–8: seven expression controls, cross-mode/fluctuation settings, bounded mode-aware prompt composer, and unified text/TTS/expression/pet-motion presentation with tool-state priority.
- Tasks 9–11: normalized partner proactive events, daily/care/intimacy/dedupe policies, persisted cadence, graceful reunion cycles, heartbeat fallback, and unfinished-topic/shared-plan continuation.
- Tasks 12–16: Profile-isolated Shared Life Store, verified event extraction, gifts and independent return gifts, full date reducer, first-voice/first-date anniversaries, anniversary recall, and shared timeline.
- Tasks 17–19: bounded offline/local life simulation, Profile journal with model generation and structured fallback, per-capability reality-link grants, one-time grant consumption, coarse activity disclosure, access log, and sensitive-app blacklist.
- Tasks 20–22: qualitative Companion tab, opt-in detailed values and expression editing, Phase A Shared Space cards, schedule/gift/date/journal/timeline management, gift editing, lifecycle controls, and cascading memory deletion.
- Tasks 23–24: disposable core integration smoke, real Electron screenshots at 980×640 and 720×500, syntax checks, full application regression, security/spec review, and this report. Distribution artifacts were intentionally not built, per the request.

## Critical constraint verification

- RP uses canonical `worldbook_presets[]`; singular `worldbook_preset` is accepted only as a migration input and is never written back.
- Task prompts exclude desire, possessiveness, RP-private events/text and adult state. RP remains an explicit mode with its existing adult-confirmation gate.
- `offline`, `no-response`, `app.closed`, interaction/intimacy refusal, and `adult-mode.off` produce no negative relationship delta in any fluctuation mode.
- Model output cannot set relationship/emotion values. Only allowlisted normalized events enter rule engines; model-supplied delta fields are ignored.
- Companion Core is the relationship truth source. Legacy Bond persistence now keeps compatibility counters while reading values as a Core projection; it cannot overwrite Core values.
- Stores and credentials remain in the main process. New sensitive/detail/shared-life/reality IPC is operation-specific, validated, clone-safe, and restricted to the full chat renderer. Preload exposes no file or credential primitive.
- Companion Core, Shared Life, Life Simulation and Journal stores use queued atomic replacement and Profile-local files, including corruption recovery where applicable.
- Deleting gifts, completed dates, timeline entries or shared events resolves and removes linked shared/core/journal/proactive references without retroactively altering already-earned relationship values.

## Validation

- Main and renderer syntax checks: pass.
- JavaScript application suite: **270 tests, 270 pass, 0 fail**.
- Disposable integration smoke: pass (Profile isolation, gift, completed date, bounded offline simulation, task/RP adult isolation, linked deletion).
- Real Electron workbench smoke: pass for Companion, Shared Space 980×640, and Shared Space minimum 720×500.
- Visual review: wide and minimum layouts retain readable hierarchy; at compact width both rails start collapsed and reopen as exclusive overlays, keeping the center workspace usable.

Artifacts:

- `artifacts/companion-core-smoke.json`
- `artifacts/companion-core-companion.png`
- `artifacts/companion-core-shared-space.png`
- `artifacts/companion-core-shared-space-720x500.png`

The full `npm test` suite passes in the developer shell, including the external Python transcription probe.

## Security and consistency review

- No renderer receives provider keys, raw screen pixels, raw activity titles/process data, arbitrary store access, or arbitrary filesystem access.
- Screen/activity one-time permissions are consumed only on an actual accepted access path; denied/unavailable links fall back without fabricated external results.
- Optional unreadable Hermes environment files now fail closed to an empty configuration instead of aborting app startup.
- Stage changes are derived from normalized relationship state, recorded as rule milestones, and cannot recursively promote themselves.
- Shared and journal content is bounded and strips sensitive-shaped fields. Core explainability logs are bounded and deletable.
- Existing `contextIsolation: true` and `nodeIntegration: false` boundaries are retained. Existing workbench/voice/tool/RP behavior remains covered by the green regression suite.

## Remaining concerns

- Calendar and weather have explicit permission/fallback plumbing but no external connector is bundled in this repository; reality-assisted dates therefore coordinate plans without claiming fetched data or real-world arrival.
- Distribution packaging was not run because the request explicitly said not to build `dist`; installer/package validation remains a release-environment step.
- Distribution packaging remains a separate release step.
