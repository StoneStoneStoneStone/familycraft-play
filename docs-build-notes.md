# Code Room build notes

- The worktree server ran on `http://127.0.0.1:8791/`. IPv6 localhost on that port was already serving another process, so the browser used the explicit IPv4 loopback. Workshop checks seeded `fc-band` before entering `game.html?room=code&debug`. The screenshot sheet follows the same entry and storage flow.
- c4 had a second shortcut even with Repeat capped at two. `Repeat 2 [IfElse(block, Hop, empty), Forward]` solved both boards a tile under par. Draft queues can contain an empty arm while editing. Run and the solver require content in both arms, which preserves the table’s prescribed lesson and eight-tile par.
- The a3 starter stores the two Forward commands and an insertion position. The editor shows the gap visually and compiles the inserted turn into the queue without sending an empty command to the runner.
- The shared quest shell’s Next suggestion ends after index 3. The room explicitly starts index 4 and uses the five-fixture band list to determine when to show Next. Reloaded completion shows the saved star total from the shell, which persists the best count per level.
- Replaced the former Code Room’s Bolt, free-build, band-chip and rotating-camera browser assertions with workshop coverage. Other rooms retain their original checks and legacy single-program helpers.
- Chrome.app could not launch under the sandbox. A temporary official Chrome Headless Shell worked with single-process Chromium and ANGLE SwiftShader WebGL. The normal browser test command was attempted before the browser implementation steps, but Chrome.app failed before executing those assertions. The headless shell later verified the workshop in a real browser. The alternate-board redraw, prediction ownership and history-cache regressions also failed in a DOM integration run before their fixes.
- The linked worktree metadata directory rejected writes to its index, HEAD lock and commit message file. Commits used a temporary index and advanced only `refs/heads/robots-code-room`. The regular index still reflects the original base, so plain `git status` can show staged reversals even though the checked-out files match the committed branch. The main checkout’s files, index and branch were left in place.
- Final review confirmed that an alternate case had to redraw against the previously displayed board, that choosing a tile offer needed to select the same robot for predictions, and that a cached Back navigation needed to preserve the live room. These corrections have regression coverage.
- The native desktop drag path remains in use with a mouse. Touch drags use pointer capture and the same editor validation. A physical drag simulated by Chromium on the 640 × 360 emulated phone failed before the touch handler and placed Forward in the Repeat body after the fix.
- The final workshop smoke run passed 27 of 27 checks. The software WebGL browser displayed both runtime models, the b3 stone fill, the c2 open gate, and the b4 fault marker on the owning tile and blocked cell.

## Final verification

All browser checks targeted the worktree server. The broader suites used a temporary Headless Shell launcher with SwiftShader WebGL, one device pixel per CSS pixel, and a wait for the loading overlay to clear when the original network-idle wait stalled. Together used separate browser processes for its two isolated profiles because single-process Chrome could not open the test’s additional browser contexts.

| Check | Outcome |
| --- | --- |
| `tests/bonebud.test.mjs` | 2 passed |
| `tests/boss-logic.test.mjs` | 17 passed |
| `tests/duo.test.mjs` | 27 passed, including all 15 counted par proofs |
| `tests/quest.test.mjs` | 39 passed |
| `tests/syntax.sh` | Passed |
| `tests/charge.test.mjs` | 5 passed |
| `tests/quest-rooms.test.mjs`, workshop subset | 27 passed with no page errors |
| `tests/quest-rooms.test.mjs`, full run | Network-idle navigation timed out. A retry that waited for the loading overlay reached the dig-room tests and timed out in a Chromium evaluation. |
| `tests/quest-shots.mjs` | 30 captures and two contact sheets, no page errors |
| `tests/dungeon.test.mjs` | 9 of 11 passed. Failed `walkPuffs` and `m1Opens`. |
| `tests/engine.test.mjs` | 25 of 39 passed. Failed `stickUpWalksForward`, `jumpOntoStep`, `shovelDigsSoilFast`, `stoneNeedsPickaxe`, `axeChopsLog`, `emptyStaminaSlows`, `sitRecoversFast`, `carrotHealsThree`, `cropGrowsWhenWet`, `harvestGivesCarrots`, `jellyDropsGelAndRespawns`, `longFallHurts`, `seaHurtsAndReturns`, and `telemetryRecords`. |
| `tests/together.test.mjs` | 12 of 17 passed. Failed `viaHomeWifi`, `hostSeenOnGuest`, `guestSeenOnHost`, `pickupRemovesEverywhere`, and `respawnSyncedToGuest`. |
