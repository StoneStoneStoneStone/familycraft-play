# Handoff for the second Claude account (FamilyCraft)

Read this whole file before starting. Live game: https://play.familyjourney.io (built from `main` of this repo by GitHub Pages).

## Project in one paragraph
FamilyCraft is a cozy, toy-style 3D voxel co-op game for families (ages 4-12, UK curriculum). A parent and kids play together on one island. It is plain JS + three.js with no build step. The engine lives in `engine/`, the tunable numbers in `engine/data/tuning.js`, the owner's tuning page in `admin.html`, and the tests in `tests/` (node + puppeteer). Read `ENGINE.md` first.

## House rules (from the owner, all must hold)
- Talk to the owner in **Thai**. Ask your questions in Thai too.
- **Never push without the owner typing "push" in your chat.** Fast-forward only. Never force-push. Work on your own branch (`acct2/<job>`).
- Before you push, merge the latest `origin/main` into your branch, run the tests your change touches, and then run the full suite once.
- Every new number goes in `engine/data/tuning.js` **and** gets a Thai label in `admin.html`.
- The game is landscape only. Check every screen at **844x390**.
- Never use purple. All player-facing text is Thai + English. Player-facing pictures must be real assets, never hand-drawn SVG icons.
- For any design or look question, show a mockup with at least 2 options and mark your pick. Ask before building.
- Never make anything worse than what is already approved. The best existing work is the minimum bar.
- Only touch the files your job needs. Other Claude rooms work in parallel on the harbour, the forge (Uncle Buffy), the profile/warp cube, the dog pet and Grandma Hootie, so stay out of those areas.

## Job 1 - Friends can follow into the mine (online co-op)
**Now:** `engine/net/net.js` line ~64 has `const SHARED = ['home', 'skull', 'dungeon'];`. The mine room is not in that list, so a guest cannot follow the host into the mine and gets sent home. The mine state lives only on the host's machine: ore blocks, digging, ore regrow (from commit cfe6a15), the daily battery lift, the drop-a-bag and the BIG BONE boss.

**Do:**
1. Read how `dungeon` is shared in `net.js`: snapshot on join, then live events. Copy that pattern for the mine.
2. The host is the source of truth. Send a mine snapshot when a guest joins. Send live events for block dig/place, ore pickup, ore regrow and the boss state.
3. Add `'mine'` to `SHARED`. Guests follow the host in and out the same way they do for the dungeon.

**Done when:**
- Two browsers (host + guest via the join link) both enter the mine and see the same ore.
- Digging on one side shows on the other side.
- Leaving brings both players back.
- There is a new test in `tests/`, in the style of the existing `together` tests, and it passes.
- The existing `together`, `engine` and `island-v5` suites are no worse than on `main`.

## Job 2 - Bug hunt, group 2
Play the live game at 844x390 as a new family: fresh save (`?fresh`), the home island, the quests (fox, beaver, robots, captain boat), fishing, harvest, the mine, the dungeon and night hunters. Also try co-op with two browsers.

For each bug, write a short reproduction. Then fix the small, safe ones with a test each. List anything big or design-related for the owner, and don't fix those yourself. Group 1 bugs are already fixed on main. Don't redo them.

**Done when:** you give the owner a Thai list of the bugs (fixed / needs a decision), each fix has its own test, and the branch is ready for the owner to say "push".

## Helpers you may use
- Gemini CLI and codex/GPT are set up only on the owner's Mac, not in the cloud. If you run in the cloud, work without them.
- Ask the owner if anything is unclear. Don't guess on design.
