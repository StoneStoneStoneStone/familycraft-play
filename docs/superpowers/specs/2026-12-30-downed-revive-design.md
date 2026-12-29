# Downed + revive design (owner picks 2026-12-18, all final)

Review page: https://claude.ai/artifact/JmLhPJxGoQzEmAgNkUzVfS. Mockups: `design/downed/out/frame-*.png` (gitignored worktree folder). Ages 4-12: cozy, never scary; no red flash, no grey screen, no death clips, never purple. TH + EN text. Landscape 844x390.

## Today (main b8c9b94)
- `engine/entity/player.js` `hurt()`: hp <= 0 → dungeon balloon if `g.rules.balloon`, else full hearts + teleport to `g.room.spawn` + 3 s shield + sign `rest`.
- `sleep()` (bed or hay) already sets `g.room.spawn` to the bed position.
- Ground drops (`engine/entity/things.js` Drops) never vanish; anyone picks them up.
- Dungeon balloon (`engine/rooms/dungeon/balloon.js`) stays exactly as it is.

## Rules
1. **Downed, not dead.** In every room without `rules.balloon`, hp <= 0 puts the player in the downed state: clip `Hit_B` → `Sit_Floor_Down` → loop `Sit_Floor_Idle`, 5 golden stars orbit the head (0.5 rev/s), soft warm-gold screen edges, camera eases 8 % closer. No input moves the player. All monsters (night skeletons too) forget and ignore a downed player: no damage, no knockback. The pickup magnet is off while downed.
2. **Buttons.** After `dazeSec` 1.5 s two buttons appear on the right, in place of the action buttons (joystick and action buttons hidden, hotbar stays visible): "รอเพื่อนช่วย / Wait for help" (hand icon) and "ลุกที่แท่นวาป / Get up at the warp" (warp-pad icon), or "ลุกที่เตียง / Get up at my bed" (bed icon) when a bed is saved. A sleepy-cloud bar at top centre shows the wait: "รอเพื่อนมาช่วย 0:38 / Waiting for a friend". Doing nothing = waiting.
3. **Wait.** Co-op: `waitSec` 45 s, then the player gets up at the get-up spot by themselves. Solo (no other player in the room): no Wait button, only Get up, auto after `soloSec` 5 s. Everyone in the room downed: all get up after `allDownSec` 4 s.
4. **Friend helps.** A standing player within `helpRange` 2.5 cells sees the action button turn into the hand button; holding it `holdSec` 3 s (green ring fills, rising beeps) revives. Releasing, leaving range or being hurt resets the ring. A second helper does not speed it up. If the wait runs out mid-hold, the hold may finish within 2 s. Clip for the helper: `Interact`.
5. **Revived by a friend.** Hearts = half of max (5 HP), `reviveShield` 3 s, clip `Sit_Floor_StandUp`, helper plays `Cheering` 0.8 s, 12 confetti pieces, floating heart on the helper, sign "ขอบคุณนะ! / Thanks!" 2 s. Nothing is lost.
6. **Get up alone (button or timeout).** Full hearts, 3 s shield (existing), teleport to the get-up spot. All materials and food in the bag and hotbar go into a **pouch** at the place the player went down. Tools, weapons, worn clothes and quest items always stay on the player.
7. **Pouch.** Stays forever (saved with the world). Only its owner can pick it up (walk onto it → everything back; what does not fit stays in the pouch). Each new fall makes a new pouch; old ones stay. The owner sees each pouch as a small pin on the minimap; other players see the pouch in the world but cannot take it.
8. **Get-up spot.** The saved bed (sleeping in a bed saves it; sign "บันทึกจุดเกิดที่เตียงนี้ / This bed is your get-up spot" + soft teal ring), else the warp pad, else the room spawn. The warp cube is not on main yet (local commit a3b2a46): until it lands the spot is bed → room spawn, read through one function so the warp can slot in. Mine: mine entrance (room spawn). Down in water: move to the nearest bank within 5 cells before sitting, else get up at the spot at once.
9. **Far friends know.** Every other player in the room gets a warm-orange hand badge sliding along the screen edge toward the downed player ("ลูกสาวล้ม! ไปช่วยกัน / <name> needs help!") and a small hand pin (about 22 px) on the minimap. Same mechanics as `engine/ui/night-cue.js`.
10. **Sounds.** Fall: soft wooden bonk. Stars: two quiet bell notes. Helping: the dungeon revive rising beeps. Cancel: quiet bubble pop. Revived: bright chime + cheer (dungeon `revive` cue). Get up alone: soft whoosh.
11. **Co-op.** Each client owns its own player's downed state and broadcasts it; guests leaving mid-help cancel it; if no helper remains the wait shortens to at most 4 s. Late joiners get current downed states and pouches from the snapshot.
12. **Numbers** live in `TUNING.downed` and get labels in `admin.html`: dazeSec 1.5, waitSec 45, soloSec 5, allDownSec 4, helpRange 2.5, holdSec 3, holdGrace 2, reviveHp 5, reviveShield 3, bankCells 5, starCount 5, starSpin .5, camPush .08, confetti 12, cheerSec .8, thanksSec 2, pinPx 22.

## Art (GPT, already made, in `design/downed/gen/`)
`icons.png` (hand, sleepy cloud), `icons2.png` (warp pad, orange hand badge, map pin), pouch from `pouch.png`. Bed icon = `img/ui/warp/ic-save.png` in the local main checkout (comes with the warp cube); until then crop a bed from GPT art. Cut them with the flat-green key route (`tools/night/chip.py`).

## Out of scope
Warp cube itself, dungeon balloon changes, a drop-item button.
