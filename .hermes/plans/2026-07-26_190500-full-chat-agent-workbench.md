# Full Chat Agent Workbench Implementation Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** Upgrade full chat into a distinctive three-column Agent workbench with real tool-capable voice tasks and high-freedom, Profile-isolated customization while keeping quick chat lightweight.

**Architecture:** Keep the existing full-chat BrowserWindow as the voice/session owner and reshape its renderer into left navigation, central conversation/tool timeline, and right control inspector. Add versioned main-process stores and pure normalization/merge/routing helpers; Renderer accesses them only through restricted IPC. Complex voice requests route through the Hermes Agent API and normalized stream events become tool execution cards before final MiniMax TTS playback.

**Tech Stack:** Electron 43, Node.js ESM, vanilla HTML/CSS/JS, node:test, Faster-Whisper Small, Hermes Agent API/SSE, MiniMax TTS, existing RP and memory bridges.

**Design source:** `docs/specs/2026-07-26-full-chat-agent-workbench-design.md`

---

## Phase 1 — Configuration foundation

### Task 1: Add versioned workspace preference normalization

**Objective:** Define one pure, testable schema for layout, appearance, routing, voice, tools, proactive, memory, shortcuts and RP.

**Files:**
- Create: `src/core/workspace-preferences.js`
- Create: `tests/workspace-preferences.test.js`

**Steps:**
1. Write failing tests for defaults, range clamping, unknown-field removal and immutable input.
2. Run `node --test tests/workspace-preferences.test.js`; expect module-not-found/failing assertions.
3. Implement `normalizeWorkspacePreferences(value)` and exported allowlists.
4. Test exact allowlists:
   - parameter profiles: `creative`, `balanced`, `precise`, `nsfw_raw`;
   - RP models: `MiniMax-M2.7`, `gpt-5.5`, `gpt-5.6-sol`.
5. Re-run the focused test; expect PASS.
6. Run `npm test`; expect all tests PASS.

### Task 2: Add RP worldbook migration and preset merge rules

**Objective:** Support multi-select worldbooks and deterministic multi-preset merging.

**Files:**
- Create: `src/core/rp-preset-merge.js`
- Create: `tests/rp-preset-merge.test.js`

**Steps:**
1. Write failing tests for `worldbook_preset` → `worldbook_presets` migration.
2. Test that writes emit only `worldbook_presets: string[]`.
3. Test ordered preset merge:
   - proactivity takes maximum;
   - worldbooks concatenate and deduplicate preserving first occurrence;
   - narrative, model and parameter profile use the last defined value;
   - undefined fields do not erase previous values.
4. Test rejection/fallback of non-allowlisted model and parameter profile.
5. Implement `normalizeRpSettings()` and `mergeConfigPresets()`.
6. Run focused tests and full suite.

### Task 3: Persist Profile-isolated workspace preferences

**Objective:** Store settings atomically with corruption recovery.

**Files:**
- Create: `src/main/workspace-preferences-store.js`
- Modify: `src/main/index.js`
- Modify: `src/preload/index.cjs`
- Create: `tests/workspace-preferences-store.test.js`
- Modify: `tests/voice-ipc-contract.test.js`

**Steps:**
1. Write failing tests for load defaults, atomic save, malformed JSON recovery and per-file/Profile isolation.
2. Implement store using temporary file + rename, retaining a `.corrupt-<timestamp>` backup.
3. Initialize store under current `app.getPath('userData')`.
4. Add clone-safe IPC:
   - `companion:workspace-preferences:get`;
   - `companion:workspace-preferences:set`;
   - `companion:workspace-preferences:reset`.
5. Expose only normalized ordinary settings through preload.
6. Run focused and full tests.

---

## Phase 2 — Distinct full-chat workbench

### Task 4: Create three-column semantic shell

**Objective:** Replace the current single workspace panel with left navigation, center timeline and right inspector without changing voice behavior.

**Files:**
- Modify: `src/chat/index.html`
- Modify: `src/chat/styles.css`
- Modify: `src/chat/app.js`
- Create: `tests/full-chat-workbench-contract.test.js`

**Steps:**
1. Write a source-contract test requiring `workbench-nav`, `workbench-conversation`, `workbench-inspector` and panel-collapse controls.
2. Verify RED.
3. Add semantic three-column DOM, retaining existing IDs used by voice tests.
4. Move existing message list, voice strip and composer into center column.
5. Add responsive behavior: below 900 px, sidebars become drawers; below 720 px, only center remains.
6. Add resize handles with keyboard-accessible width adjustments.
7. Persist column widths and collapse state through workspace preference IPC.
8. Run contract tests, full suite and Electron screenshot smoke.

### Task 5: Add session, task, attachment and memory navigation

**Objective:** Make the left rail a real resource navigator rather than decorative UI.

**Files:**
- Create: `src/main/chat-session-store.js`
- Create: `src/core/chat-session.js`
- Modify: `src/main/index.js`
- Modify: `src/preload/index.cjs`
- Modify: `src/chat/app.js`
- Create: `tests/chat-session-store.test.js`
- Create: `tests/full-chat-navigation.test.js`

**Steps:**
1. Write tests for session create/rename/search/favorite/archive/delete/export and bounded history.
2. Implement atomic per-Profile session store; never persist pending placeholders, raw audio, credentials or screenshots.
3. Add IPC for session CRUD and export.
4. Render left tabs: Sessions, Tasks, Files, Memory, Presets.
5. Wire Memory tab to existing scoped memory endpoints; label shared/task/RP clearly.
6. Add explicit “transfer to full chat” input contract for quick chat; do not silently import short history.
7. Verify session restart persistence and task/RP isolation.

### Task 6: Add complete Markdown and message actions

**Objective:** Give full chat rich durable conversation behavior distinct from quick chat.

**Files:**
- Create: `src/chat/markdown.js`
- Modify: `src/chat/app.js`
- Modify: `src/chat/styles.css`
- Create: `tests/chat-markdown.test.js`
- Modify: `tests/chat-voice-contract.test.js`

**Steps:**
1. Write failing tests for escaped HTML, headings, lists, tables, fenced code and safe links.
2. Implement a minimal sanitizer-backed renderer without allowing arbitrary HTML/script.
3. Add message actions: edit/resend user, branch from message, copy/replay/favorite/export assistant.
4. Preserve plain-text content for TTS and history storage.
5. Verify keyboard navigation, long code blocks and Chinese content.

---

## Phase 3 — Tool execution timeline and voice Agent

### Task 7: Define normalized Agent stream events

**Objective:** Represent text deltas and tool lifecycle independently of provider wire format.

**Files:**
- Create: `src/core/agent-stream-events.js`
- Modify: `src/main/hermes-agent-client.js`
- Create: `tests/agent-stream-events.test.js`
- Modify: `tests/hermes-agent-client.test.js`

**Steps:**
1. Write failing tests for normalized events:
   - `response.started`;
   - `text.delta`;
   - `tool.started`;
   - `tool.progress`;
   - `tool.completed`;
   - `tool.failed`;
   - `response.completed`;
   - `response.error`.
2. Redact credentials and bound parameter/output summaries.
3. Extend `chatStream()` parser to yield normalized events while preserving the existing text-only compatibility API.
4. Verify malformed SSE lines, HTTP errors and cancellation.

### Task 8: Render tool execution cards

**Objective:** Show real execution status, duration, safe summaries, result/error and retry in the central timeline.

**Files:**
- Create: `src/chat/tool-card.js`
- Modify: `src/chat/app.js`
- Modify: `src/chat/styles.css`
- Create: `tests/tool-card.test.js`
- Create: `scripts/full-chat-tool-smoke.mjs`

**Steps:**
1. Write failing reducer/DOM contract tests for ordered lifecycle transitions.
2. Implement card states and elapsed-time display.
3. Add retry only when the event declares retryable; do not replay irreversible completed actions.
4. Keep tool cards out of long-term message text but retain bounded execution metadata in session tasks.
5. Run a real harmless tool request through Hermes and capture screenshot/report.

### Task 9: Route complex voice requests to Hermes tools

**Objective:** Make spoken actionable requests execute through the full Agent loop.

**Files:**
- Modify: `src/main/voice-agent-router.js`
- Modify: `src/main/index.js`
- Modify: `src/chat/app.js`
- Modify: `tests/voice-agent-router.test.js`
- Create: `tests/voice-tool-routing.test.js`
- Create: `scripts/voice-tool-e2e-smoke.mjs`

**Steps:**
1. Write failing tests for spoken file/system/web/code/reminder requests bypassing local Ollama.
2. Add route modes: `auto`, `always-agent`, `chat-only`; normalize from workspace preferences.
3. Ensure task mode uses Hermes; RP remains on RP backend and cannot invoke task tools implicitly.
4. Stream Agent events to tool cards while voice state advances `transcribing → planning → tool → summarizing → speaking`.
5. Speak final answer by default; optionally speak safe key progress.
6. Propagate one AbortSignal through Agent, stream, TTS and UI cleanup.
7. E2E: feed known TTS command such as “检查当前系统磁盘空间并汇总” through real Electron ASR, verify a real system tool event and spoken final result.

### Task 10: Add tool permission policy

**Objective:** Enforce client-side preference gates without bypassing Hermes safety confirmations.

**Files:**
- Create: `src/core/tool-permissions.js`
- Modify: `src/main/index.js`
- Modify: `src/chat/app.js`
- Create: `tests/tool-permissions.test.js`

**Steps:**
1. Write tests for `ask-every-time`, `low-risk-auto`, `fully-auto` and per-category overrides.
2. Add path/domain allowlist normalization; reject traversal and invalid domains.
3. Render confirmation cards with action, target, risk and effect summary.
4. Keep Hermes tool-layer confirmation authoritative even when client is “fully-auto”.
5. Verify rejected requests are not reported as executed.

---

## Phase 4 — High-freedom customization

### Task 11: Build right-side settings inspector

**Objective:** Expose Run, Voice, Memory, Proactive and Customize tabs.

**Files:**
- Create: `src/chat/settings-inspector.js`
- Modify: `src/chat/index.html`
- Modify: `src/chat/styles.css`
- Modify: `src/chat/app.js`
- Create: `tests/settings-inspector.test.js`

**Steps:**
1. Write contract tests for every tab and reset controls.
2. Bind controls to normalized workspace preference IPC.
3. Add dirty-state, Save, Reset section and Reset all.
4. Disable unsupported controls with explanation rather than silently ignoring values.
5. Verify reload persistence and Profile isolation.

### Task 12: Add layout and appearance customization

**Objective:** Allow safe visual customization without arbitrary CSS/JS.

**Files:**
- Create: `src/chat/theme-preferences.js`
- Modify: `src/chat/styles.css`
- Modify: `src/chat/settings-inspector.js`
- Create: `tests/theme-preferences.test.js`

**Steps:**
1. Test color parsing, opacity/blur/font/scale bounds and unsafe URL rejection.
2. Implement CSS custom-property application for accent, background, glass, typography, density and motion.
3. Support local background image selected through main-process file dialog, copied to Profile data; never accept arbitrary `file://` paths from Renderer.
4. Add reduced-motion and low-performance modes.
5. Screenshot default and customized variants at 1x/2x DPR.

### Task 13: Add routing, model and RP customization

**Objective:** Configure models and presets only inside approved contracts.

**Files:**
- Modify: `src/chat/settings-inspector.js`
- Modify: `src/main/rp-bridge-client.js`
- Modify: `src/main/index.js`
- Modify: `tests/rp-bridge-client.test.js`
- Modify: `tests/rp-preset-merge.test.js`

**Steps:**
1. Add UI for task route, local voice model, RP model, parameter profile, config presets and multi-select worldbooks.
2. Submit `worldbook_presets` only; accept `worldbook_preset` only during migration.
3. Enforce RP model and parameter allowlists in main, not only Renderer.
4. Pass merged `rp_settings` and selected worldbooks to RP bridge.
5. Verify actual remote RP request payload and harmless response.

### Task 14: Add detailed voice customization

**Objective:** Make microphone/VAD/TTS/barge-in/progress speech configurable within safe ranges.

**Files:**
- Create: `src/core/voice-preferences.js`
- Modify: `src/chat/app.js`
- Modify: `src/main/voice-backend.js`
- Modify: `src/main/minimax-speech-stream.js`
- Create: `tests/voice-preferences.test.js`
- Modify: `tests/voice-backend.test.js`

**Steps:**
1. Write range and default tests for noise gate, silence, preroll, interruption, speed, pitch, volume and progress policy.
2. Apply Renderer capture settings per new recording turn.
3. Apply the same MiniMax prosody preferences to REST and WebSocket paths and include them in cache key.
4. Add “Restore recommended settings”.
5. Verify real microphone, barge-in and TTS playback.

### Task 15: Add proactive, memory, privacy and shortcuts customization

**Objective:** Complete the user-controlled settings surface.

**Files:**
- Modify: `src/main/proactive-store.js`
- Modify: `src/core/proactive-preferences.js`
- Create: `src/core/privacy-preferences.js`
- Create: `src/core/shortcut-preferences.js`
- Modify: `src/chat/settings-inspector.js`
- Create: `tests/privacy-preferences.test.js`
- Create: `tests/shortcut-preferences.test.js`

**Steps:**
1. Add quiet times, cooldown, daily cap and content-weight normalization.
2. Add memory auto-write rules and sensitive-content deny patterns.
3. Add screen-capture blocked-app list and retention policy; default remains no raw image storage.
4. Add configurable action buttons, prompt templates and keybindings; reject duplicate/reserved keys.
5. Do not allow custom JavaScript or plaintext credentials.
6. Verify proactive and shortcut behavior after restart.

---

## Phase 5 — Integration, polish and distribution

### Task 16: Preserve quick-chat simplicity and transfer contract

**Objective:** Prevent feature creep in quick chat while allowing explicit escalation.

**Files:**
- Modify: `src/mini-chat/index.html`
- Modify: `src/mini-chat/main.js`
- Modify: `src/main/index.js`
- Modify: `tests/mini-chat-renderer.test.js`

**Steps:**
1. Write tests proving quick chat has no tool timeline/settings inspector.
2. Add explicit “转入工作台” action for current draft/selected message.
3. Open full chat with mode + one transferred input; do not copy all quick history.
4. Verify orb/panel native sizes, drag and full-chat opening remain correct.

### Task 17: Accessibility and responsive polish

**Objective:** Make the dense workbench usable with keyboard and narrow windows.

**Files:**
- Modify: `src/chat/index.html`
- Modify: `src/chat/styles.css`
- Modify: `src/chat/app.js`
- Create: `tests/full-chat-accessibility.test.js`

**Steps:**
1. Add landmarks, labels, focus order, visible focus and keyboard resize/collapse.
2. Ensure status announcements are concise and do not re-read full tool output.
3. Test 720×500, 980×640 and wide desktop layouts.
4. Verify no vertical single-character wrapping in status/action buttons.

### Task 18: Full regression and real E2E

**Objective:** Prove the workbench, voice tools, customization and legacy features together.

**Files:**
- Create: `scripts/full-chat-workbench-smoke.mjs`
- Create: `scripts/voice-complex-tool-smoke.mjs`
- Update: `artifacts/*` reports/screenshots

**Steps:**
1. Run syntax checks and `npm test`; expect all PASS.
2. Launch Profile-isolated development Electron.
3. Verify quick casual voice local route.
4. Verify spoken complex tool request uses Hermes and creates tool cards.
5. Verify TTS final answer and barge-in cancellation.
6. Verify task/RP memory isolation, RP worldbook multi-select and preset merge.
7. Verify customized layout/theme/voice persists across restart and differs by Profile.
8. Re-run mini-chat, pet scale, drag, background voice, proactive voice and activity tests.

### Task 19: Package and verify all distribution shapes

**Objective:** Deliver tested win-unpacked, Portable and NSIS artifacts.

**Files:**
- Modify if needed: `package.json`
- Output: `dist/win-unpacked/`
- Output: `dist/Kaltsit-Companion-*-Portable.exe`
- Output: `dist/Kaltsit-Companion-*-Setup.exe`

**Steps:**
1. Kill only project Electron/Kaltsit processes and confirm no output locks.
2. Run `npm run dist` once as a tracked background process; wait for actual exit code.
3. Inspect packaged ASAR and unpacked ASR model/scripts.
4. Launch `win-unpacked` with isolated smoke Profile.
5. Launch Portable and capture workbench screenshot/report.
6. Silently install NSIS to a temporary directory, launch installed executable and confirm uninstaller.
7. Record exact byte sizes and SHA-256 hashes.
8. Confirm no Electron/Kaltsit/7za/makensis test processes remain.

---

## Validation commands

```bash
node --check src/main/index.js
node --check src/chat/app.js
node --test tests/workspace-preferences.test.js
node --test tests/rp-preset-merge.test.js
node --test tests/voice-tool-routing.test.js
npm test
npm run dist
sha256sum dist/*.exe
```

## Risks and mitigations

- **Hermes API model/account incompatibility:** expose API/tool health separately; use truthful fallback text and never render HTTP errors as character dialogue.
- **Dense UI regressions:** preserve existing IDs during shell migration, add responsive contract tests and Electron screenshots at multiple dimensions.
- **Voice latency on complex tools:** keep ASR local, stream safe tool progress, speak final only by default, and keep cancellation end-to-end.
- **Unsafe customization:** normalize in main; no arbitrary Renderer JavaScript/CSS, raw file paths or secrets.
- **Preset ambiguity:** ordered merge is deterministic and covered by exact tests.
- **Package time/locks:** one tracked build at a time; terminate project processes before build and verify artifacts after true exit.

## Completion criteria

- Full chat visibly functions as a three-column Agent workbench and remains distinct from quick chat.
- A spoken complex request performs a real Hermes tool operation, renders tool cards and speaks the grounded result.
- High-freedom settings persist per Profile and cannot escape allowlists/ranges/security boundaries.
- RP multi-worldbook and legacy migration behavior are verified.
- All automated tests and all three packaged distribution smokes pass.
