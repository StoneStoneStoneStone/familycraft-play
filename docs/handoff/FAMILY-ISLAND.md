# Proposal: family account and online save ("family island")

From the second Claude account (acct2), 2026-12-20. For the owner and for the room that owns the profile / start screen.
Nothing is built yet. This file is a proposal and a request to agree who does which part.

## Why
Owner: "Like Nintendo Switch. The child may change device, so they log in with an ID and get their island. Dad on another device plays in the SAME island as a co-owner, not as a visitor and not on a separate island."

Today every device has its own island in `localStorage` (`fc-save2-home`), and in co-op only the device that made the room is the owner; everyone else is a visitor who never saves the home.

## Decided by the owner (2026-12-20)
- **One island per family account.** Everyone in the family is a co-owner.
- **Sign-in: 6-digit code by e-mail**, done by a parent once per device. Children never type a password.
- **Bag, coins and bought outfits are per person.** The family shares the island (and its storage). **Each person starts fresh at their first sign-in** (their own coins and outfits count from zero from then on). The owner treats everything played before accounts as a demo, so the coins and outfits now on a device are not carried over or split.
- **Island slots, like Minecraft saves.** **The family starts with a new island in slot 1.** Everything played before accounts is a demo: the island now on a device is not moved into the account, not merged and not turned into a slot. (Proposal: leave that old island on the device for play without signing in, never delete it.) The game is not open to the public yet, and the owner may reset account data again before it opens, so the save format needs a version number and a clean way to wipe and restart. A "+" slot starts a new island. **Four slots per family** (so dad, mum and two children can each start one). Every slot belongs to the whole family: any owner can play on any island, for example dad starts island 1, a child carries on with it, and later starts island 2. When all four are full, the only way to start a new island is to delete an old one (needs a clear confirm step, because it cannot be undone).
- **Owners:** every profile in the family account (dad, mum, each child) is an owner and can do everything on the island, from any device signed in to the account.
- **Friends:** anyone who joins with the room key. A friend can do less than an owner, and can only be on the island while at least one owner is playing.
- **Friends and quests:** a friend can help with the work of a quest (find things, repair), but the quest progress belongs to the owners' family, and only an owner takes or hands in a quest.
- **Friends may dig and break anything** (no protected house zone). Instead, **an owner can remove a friend from the room.** Proposal for the details: any owner can do it from the friend's name in the room list, with one confirm step; the room key changes so the same key does not let them straight back in; the friend goes home with their own bag. What a friend broke stays broken: the owner accepts that as part of playing together, so there is no undo of a friend's changes (the older snapshots are only for save loss from device or network trouble).
- **Friends may not** (proposed, owner has not objected): spend an owner's coins, put the lift battery in, open the family's storage, sail the boat away.
- This is its own job, apart from the bug hunt and the mine co-op.
- Screens picked (mockups in `family-island/`, 844x390): `loginA.png`, `pickA.png`, `slotA.png`. The B pictures are the options not picked. Pairing a second device by QR (`loginB.png`) may come later as a secondary button.

## To fix when building the screens (from review, agreed)
- Show the 6 code boxes only after "send code". Support paste, autofill, resend, change e-mail.
- "Play without signing in" stays, but smaller, and it says the save stays on this device only.
- A child always picks their own face first; the game then takes them into the same island. The badge on a portrait only says "playing now" (not "join"), and must not cover the ring.
- Check the landscape keyboard on a real phone.
- The QR in `loginB.png` and the island pictures in the cards are placeholders. The "+" must use the same real icon as today's "add person" button.

## Facts from the code
- All persistence goes through `store` in `engine/core/core.js`. One persistent room (home). Mine has its own keys. About 25 small keys (coins, owned items, profiles, settings).
- `engine/data/profiles.js`: profiles per device (`fc-profiles`), coins and owned items shared by the device. So the model already is "one island per device, shared by the family"; this job moves it from device to account.
- Supabase is already wired (`fc-config.js`, publishable key, RLS): co-op transport, published tuning, telemetry, admin sign-in by magic link. Players have no sign-in; the landing page "sign in" button is a dead link.

## Design rules (second review by GPT 6.3, all accepted)
1. **One atomic snapshot** for everything that depends on each other (world, bags, coins, quests). Device settings stay local. Keep several older snapshots and a tested restore.
2. **One writer at a time, decided by the server.** A lease with an increasing owner token; every commit checks membership, token, expiry and expected revision in one database function. A stale writer is rejected and its progress is kept apart, not deleted.
3. **Offline play is a local branch.** Upload on reconnect only if the cloud revision did not move; otherwise keep both and let a parent choose.
4. **Do not rely on `pagehide`.** Save locally on every meaningful change, upload often while playing, retry until the server confirms. Show "saved on this device / saved online / needs attention".
5. **Authorisation:** `families` and `family_members` tables, RLS on `auth.uid()` for saves, profiles, leases and backups. Clients cannot grant membership. Check that a signed-in parent never gets admin rights (`admin.html` uses the same project).
6. **Children's data:** family id, nicknames and game state only. No child e-mail or real name. Parent can delete the data and remove a device. Thai PDPA (and COPPA if US players) to be checked by a person before launch.
7. **Host hand-over is last.** First planned hand-over (freeze, commit, confirm, pass on), then crash recovery.

## Phases
| Phase | Result |
|---|---|
| 0 | Agree ownership, what is in the snapshot, recovery. Tests for restore. (No migration of old device saves: the owner decided they are a demo.) |
| 1 | Sign-in, family membership, RLS, tests that one family cannot read another. |
| 2 | Online save, one device at a time, island slots. Change device and the island follows. |
| 3 | Two devices of one family play together as co-owners. Per-person bags. |
| 4 | The first device drops out and the other carries on. |

Release gate: force-close Safari, cut Wi-Fi mid-save, expired sign-in, two tabs, removed device. Each must leave progress recoverable.

## What this job needs in the profile / start-screen zone
Three things on the "Who's playing?" screen (`engine/ui/dressing-room.js`, `css/dressing-room.css`):
1. A "playing now" badge on a portrait.
2. A small "saved online" status chip.
3. An entry to the account screen and to the island slots screen.

**Proposed split:** the profile room builds these three screen parts and the sign-in / slots screens. acct2 builds the account, database, lease and save sync, and gives the screens one small module to read from (who is online, save status, list of islands, sign-in calls), so the two rooms do not edit the same files. `engine/data/profiles.js` will need the profiles to come from the account instead of `fc-profiles`; that change should be made by the profile room or agreed line by line.

If the profile room prefers that acct2 builds the screens too, please list the files not to touch.

## Open questions
- Who may delete an island when all four slots are full? Proposal: needs the parent's 6-digit e-mail code, like sign-in.
