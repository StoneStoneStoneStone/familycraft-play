// Talkable hosts that stand in the world (owner, 2026-11-26): walk up, a talk button appears, the camera lifts to
// frame the two of you, the host speaks in their own voice, you pick what to play, and their mini-game opens on
// top of the island. The island keeps running underneath, so coming back is instant.
// A host is data (NPCS); the engine part (Npcs) knows nothing about any one game.
import * as THREE from 'three';
import { loadCharacter, Animator } from './character.js';
import { clay } from '../fx/materials.js';
import { i18n } from '../core/i18n.js';
import { TUNING } from '../data/tuning.js';
import { TALK_SONGS } from '../fx/songs.js';
import { attachHostResults } from '../ui/host-results.js';
import { boot } from '../core/boot.js';

// Where the mini-games live. In dev serve.mjs mounts ../familycraft-home at /home/; in production deploy it at the same path.
const GAMES = 'home/';

// an islander without a 3D model yet: the greeting portrait on an upright card that always faces the camera
function flatNpc(def){
  const g = new THREE.Group(), tex = new THREE.TextureLoader().load(def.bust + def.flat + def.ext, t => { s.scale.set(def.size * t.image.width / t.image.height, def.size, 1); });
  tex.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: .1 })); s.center.set(.5, 0); s.scale.set(def.size * .7, def.size, 1); g.add(s); g.userData.flat = true; return g;
}
export const NPCS = {
  sing: {
    id: 'sing', color: '#E2782A', file: 'models/npc-sing.glb', size: 1.5, th: 'จิ้งจอกซิ่ง', en: 'Zoomy Fox',
    bust: 'img/npc/sing/', ext: '.webp', bustScale: .88,   /* bustScale: his head is drawn bigger in the art; .88 brings it to the others' size on the talk card (css/npc.css --bustH) */ voice: 'music/voice/jingjok-sing/', game: GAMES + 'race.html', prop: 'kart',
    near: { th: ['เฮ้! มาแข่งกันไหม?', 'ช้าจังเลย มาเร็วๆ สิ!', 'วันนี้ฉันซิ่งกว่าลมอีกนะ!', 'กล้าท้าฉันไหมล่ะ?'], en: ['Hey! Fancy a race?', 'So slow! Come on, faster!', 'I’m faster than the wind today!', 'Dare to take me on?'] },
    subjects: [{ id: 'math', th: 'เลข', en: 'Maths' }, { id: 'en', th: 'อังกฤษ', en: 'English' }, { id: 'th', th: 'ไทย', en: 'Thai' }],
    levels: [{ th: 'ง่าย', en: 'Easy' }, { th: 'กลาง', en: 'Medium' }, { th: 'ยาก', en: 'Hard' }],
    // each line: [face, voice clip, text]; `s` is the chosen subject
    lines: {
      th: s => [['stop', 'talk-1', 'เฮ้ย หยุดก่อน! ฉันคือจิ้งจอกซิ่ง เร็วที่สุดบนเกาะนี้ อันดับสองคือลมนะ'],
                ['point', 'talk-2', 'วันนี้ฉันขอท้าเธอ มาแข่งแก้โจทย์กัน! กล้าไหมล่ะ หรือจะกลับไปนอนกลางวันดี'],
                ['smug', 'talk-3', 'ลอดประตูที่คำตอบถูก รถจะพุ่ง ถ้าชนะฉันได้ มีของดีให้แน่ แต่บอกไว้ก่อน ยังไม่มีใครชนะฉันเลย... ตั้งแต่เมื่อวาน']],
      en: s => [['stop', 'talk-1', 'Hey, hold up! I am Zoomy Fox, the fastest on this island. Second place is the wind.'],
                ['point', 'talk-2', 'Today I challenge you to a question race! Do you dare, or is it nap time?'],
                ['smug', 'talk-3', 'Drive through the gate with the right answer and your kart zooms. Beat me and there is a treat. Nobody has beaten me yet... since yesterday.']]
    },
    words: { th: { talk: 'คุยกับ', pick: 'เลือกโจทย์ที่จะแข่ง', subject: 'หมวด', level: 'ระดับ', next: 'ต่อไป', go: 'รับคำท้า!', later: 'ไว้ก่อน', close: 'ปิด', closer: 'เดินเข้าไปใกล้จิ้งจอกซิ่งอีกนิดนะ', won: 'ชนะจิ้งจอกซิ่งแล้ว เก่งมาก!', lost: 'เกือบแล้ว ลองท้าใหม่ได้เสมอ', right: 'ตอบถูก {a}/{b} ข้อ' },
             en: { talk: 'Talk to', pick: 'Pick what to race on', subject: 'Subject', level: 'Level', next: 'Next', go: 'Challenge accepted!', later: 'Not now', close: 'Close', closer: 'Walk a little closer to Zoomy Fox', won: 'You beat Zoomy Fox. Great job!', lost: 'So close. Challenge him again any time', right: '{a}/{b} correct' } }
  },
  // Boss Otter / เถ้าแก่นาก (spec docs/superpowers/specs/2026-12-08-trade-boat-daily-design.md): the trading boat's merchant. Talk -> his lines as cards (rooms/trade-shop.js), then his shop panel.
  // Lines from design/trade-boat/merchant/boss-otter-dialogue.md, each [pose, text]; poses are the busts in img/npc/otter/. Voiced in Thai (ElevenLabs, owner's order 2026-12-16): music/voice/otter/<say key>-<n>-th.mp3.
  otter: {
    id: 'otter', color: '#D2413A', file: 'models/npc-otter.glb', size: 1.6, still: true,   /* fox-sized (owner 2026-12-09); made like Uncle Beaver (local Hunyuan3D-2mv, tools/gen3d_mv.py + paint3d.py + rig3.py); still = no arm wave (its one-piece sleeve tears when the arm lifts), he sways and nods instead */ th: 'เถ้าแก่นาก', en: 'Boss Otter', bust: 'img/npc/otter/', ext: '.webp', bustScale: 1, voice: 'music/voice/otter/', voiceLangs: ['th'], flat: 'greet', subjects: [], levels: [],
    near: { th: ['แวะมาดูของก่อนสิจ๊ะ!', 'ผักสวยๆ เอามาแลกเหรียญได้นะ!', 'วันนี้มีของดีมาด้วยนะ!', 'หวัดดี! ขึ้นเรือมาคุยกันก่อน'], en: ['Come and have a look!', 'Got nice crops? Swap them for coins!', 'I brought something good today!', 'Hello! Hop aboard for a chat.'] },
    lines: { th: () => [], en: () => [] },
    say: { th: {"first": [["greet", "หวัดดี! ฉันเถ้าแก่นาก เจ้าของร้านลอยน้ำ!"], ["story", "ฟังนี่สิ! ฉันเคยเจอคลื่นสูงกว่าหลังคาเรือ!"], ["point", "เอาผักมาแลกเหรียญ หรือแวะดูของก็ได้"], ["order", "ใบสั่งนี้ทั้งบ้านช่วยกันทำได้จ้ะ"]], "morning": [["greet", "อรุณสวัสดิ์! เรือเข้าเทียบท่าแล้วจ้ะ"], ["greet", "หวัดดี! วันนี้นกนางนวลมาถึงก่อนฉันอีก"]], "open": [["point", "ร้านเปิดแล้ว วันนี้มีของสามอย่าง กับปุ๋ยพิเศษจ้ะ"]], "sold": [["wink", "รับผักขึ้นเรือแล้วจ้ะ นี่เหรียญของเธอ!"]], "bought": [["greet", "นี่ของที่เธอเลือกจ้ะ ขอบใจนะ!"]], "poor": [["sorry", "เหรียญยังไม่พอจ้ะ แวะดูเฉย ๆ ก็ได้นะ"]], "orderNew": [["order", "ใบสั่งวันนี้มาแล้ว ดูสิว่าต้องใช้ผักอะไร"]], "orderPart": [["order", "ผักที่ส่งมาติ๊กไว้แล้วจ้ะ นี่ส่วนที่เหลือ"]], "orderDone": [["joy", "ครบแล้ว! หมวกฉันดีใจจนลอยเลย!"], ["joy", "เย่! รับเหรียญกับของพิเศษไปเลยจ้ะ!"]], "orderAlready": [["order", "วันนี้ส่งครบแล้วจ้ะ พรุ่งนี้มีใบใหม่"]], "soon": [["far", "แดดใกล้ลับแล้ว อีกเดี๋ยวฉันจะออกเรือจ้ะ"]], "bye": [["bye", "บ๊ายบาย พรุ่งนี้เจอกันที่ท่าเดิมนะ"]], "chat": [["laugh", "ฉันเจอหินฟ้าที่เกาะกระจก นึกว่าเป็นท้องฟ้าชิ้นจิ๋ว!"], ["story", "ฟังนี่สิ! ลมที่เกาะลมหวีดผิวปากเป็นเพลงได้!"], ["wow", "ข้าวโพดที่เกาะจิ๋วเล็กจนนกกินทีเดียวหมดฝัก!"], ["story", "ฉันจามที่เกาะเสียงสะท้อน ภูเขาจามตอบตั้งสามที!"], ["wink", "ที่เกาะปูเดินข้าง ฉันเดินตามจนเลยบ้านตัวเอง!"]]},
           en: {"first": [["greet", "Ahoy! I’m Boss Otter, owner of this floating shop!"], ["story", "Listen to this! I once met a wave taller than my boat’s roof!"], ["point", "Trade your crops for coins, or just have a look around."], ["order", "Your whole family can help fill this order."]], "morning": [["greet", "Morning! I’ve just tied up at the pier."], ["greet", "Morning! The gulls beat me here again."]], "open": [["point", "Shop’s open! Three things today, and special fertiliser."]], "sold": [["wink", "Crops aboard! Here are your coins."]], "bought": [["greet", "Here’s what you picked. Thank you!"]], "poor": [["sorry", "You’re a few coins short. You’re welcome to just look."]], "orderNew": [["order", "Today’s order is here. Let’s see which crops it needs."]], "orderPart": [["order", "I’ve ticked off what you brought. Here’s what’s left."]], "orderDone": [["joy", "All done! Even my cap jumped for joy!"], ["joy", "Hooray! Here are your coins and a special gift!"]], "orderAlready": [["order", "You’ve filled today’s order. There’s a new one tomorrow."]], "soon": [["far", "The sun’s nearly down. I’ll set sail soon."]], "bye": [["bye", "Bye for now. See you at this pier tomorrow."]], "chat": [["laugh", "I found this blue pebble on Mirror Isle. I thought it was a bit of sky!"], ["story", "Listen to this! The wind on Whistling Isle can whistle a tune!"], ["wow", "Corn on Tiny Isle is so small, a bird can eat a whole cob in one bite!"], ["story", "I sneezed on Echo Isle. The mountain sneezed back three times!"], ["wink", "On Sideways Crab Isle, I copied the crabs and walked right past my door!"]]} },
    words: { th: { talk: 'คุยกับ', next: 'ต่อไป', close: 'ปิด', later: 'ไว้ก่อน', closer: 'เดินเข้าไปใกล้เถ้าแก่นากอีกนิด', shop: 'ซื้อขายของ', nothing: 'ไม่มีอะไร' },
             en: { talk: 'Talk to', next: 'Next', close: 'Close', later: 'Not now', closer: 'Walk a little closer to Boss Otter', shop: 'Buy & sell', nothing: 'Nothing, thanks' } }
  },
  // Uncle Beaver (bridge-game session request, familycraft-home/bridge/ISLAND-REQUEST.md): his bridge game opens after his workshop is fixed.
  // Voiced (ElevenLabs ToNCe, 2026-12-05): greeting music/voice/beaver/greet-N-<lang>, quest lines music/voice/beaver/quest/<id>-<lang>. Talk -> pick the age band -> the page picks the next job itself.
  beaver: {
    id: 'beaver', color: '#8A5632', file: 'models/npc-beaver.glb', size: 1.4, th: 'ลุงบีเวอร์', en: 'Uncle Beaver',
    near: { th: ['หวัดดีหลานๆ! มาช่วยลุงสร้างสะพานกัน!', 'มาพอดีเลย ลุงมีงานให้ทำ!', 'ไม้ หิน เชือก ลุงพร้อมแล้ว!', 'แวะมาคุยกับลุงก่อนสิ!'], en: ['Hello, kids! Come and build a bridge with me!', 'Just in time! I’ve got a job for you!', 'Wood, stone, rope, I’m all set!', 'Come and have a chat with me!'] }, bust: 'img/npc/beaver/', ext: '.webp', bustScale: 1, voice: 'music/voice/beaver/', game: GAMES + 'bridge.html', prop: 'workshop',
    subjects: [{ id: 'a', th: 'ง่าย (4–6 ขวบ)', en: 'Easy (age 4–6)' }, { id: 'b', th: 'ท้าทาย (7–9 ขวบ)', en: 'Harder (age 7–9)' }], levels: [],
    url: (n, band) => { const back = new URL('back.html', location.href).href; return n.def.game + '?band=' + band + '&lang=' + i18n.lang + '&back=' + encodeURIComponent(back); },
    lines: {
      th: () => [['smug', 'greet-1-th', 'สวัสดีจ้ะ ลุงบีเวอร์เอง ช่างสร้างสะพานประจำเกาะ'], ['point', 'greet-2-th', 'ช่วยลุงสร้างสะพานให้แข็งแรงหน่อยไหม แต่ละงานลุงมีค่าแรงให้นะ'], ['laugh', 'greet-3-th', 'วางชิ้นส่วน แล้วดึงคันโยกทดสอบ ถ้าลูกบอลข้ามได้ ผ่าน!']],
      en: () => [['smug', 'greet-1-en', "Hello there! I'm Uncle Beaver, the island's bridge builder."], ['point', 'greet-2-en', 'Will you help me build strong bridges? Every job pays a wage.'], ['laugh', 'greet-3-en', 'Place the parts, pull the lever to test. If the ball gets across, you pass!']]
    },
    words: { th: { talk: 'คุยกับ', pick: 'เลือกระดับงาน', subject: 'ระดับ', level: '', next: 'ต่อไป', go: 'ไปสร้างสะพาน!', later: 'ไว้ก่อน', close: 'ปิด', closer: 'เดินเข้าไปใกล้ลุงบีเวอร์อีกนิด', wage: 'ลุงบีเวอร์จ่ายค่าแรง {n} เหรียญ', broken: 'เพิงช่างยังพังอยู่' },
             en: { talk: 'Talk to', pick: 'Pick a level', subject: 'Level', level: '', next: 'Next', go: "Let's build!", later: 'Not now', close: 'Close', closer: 'Walk a little closer to Uncle Beaver', wage: 'Uncle Beaver paid you {n} coins', broken: 'The workshop is still broken' } }
  },
  // Robobit + TurBot (spec docs/superpowers/specs/2026-12-02-coding-robots-design.md §4; lines design/npc-coder/robots-script.md, owner-tuned 2026-12-10).
  // Their unlock quest (rooms/quest-robots.js) gives every card; finished, the cards end in their code room (game.html?room=code).
  // ownAnim: the quest plays the GLB's own clips (idle, sleep, hop, win); bust + card face = img/npc/robots/robobit-<pose>.webp.
  // Voiced in Thai (owner 2026-12-18, free): Robobit = macOS Kanya + robot filter, TurBot = Microsoft Niwat (edge-tts), both open on their A beep;
  // one folder for both, a card's clip = music/voice/robots/<line id>-th.mp3 (rooms/quest-robots.js), code-room clips in music/voice/robots/code/.
  robobit: {
    id: 'robobit', color: '#2F5DC0', file: 'models/robobit-anim.glb', get size(){ return TUNING.robots.rabbitSize; }, th: 'โรโบบิท', en: 'Robobit', bust: 'img/npc/robots/robobit-', ext: '.webp', mapFace: 'img/npc/robots/robobit-face-greet.webp', still: true, ownAnim: true, voice: 'music/voice/robots/', voiceLangs: ['th'],
    near: { th: ['หวัดดี! ดูตรงนี้ ๆ กองที่กะพริบตาได้นี่ไง!'], en: ['Hi! Over here, look! I’m the pile that blinks!'] },
    subjects: [], levels: [], lines: { th: () => [], en: () => [] },
    words: { th: { talk: 'คุยกับ', next: 'ต่อไป', close: 'ปิด', later: 'ไว้ก่อน', closer: 'เดินเข้าไปใกล้โรโบบิทอีกนิด' },
             en: { talk: 'Talk to', next: 'Next', close: 'Close', later: 'Not now', closer: 'Walk a little closer to Robobit' } }
  },
  turbot: {
    id: 'turbot', color: '#5E9A34', file: 'models/turbot-anim.glb', get size(){ return TUNING.robots.turtleSize; }, th: 'เทอร์บอท', en: 'TurBot', bust: 'img/npc/robots/turbot-', ext: '.webp', mapFace: 'img/npc/robots/turbot-face-greet.webp', still: true, ownAnim: true, voice: 'music/voice/robots/', voiceLangs: ['th'],
    near: null, subjects: [], levels: [], lines: { th: () => [], en: () => [] },
    words: { th: { talk: 'คุยกับ', next: 'ต่อไป', close: 'ปิด', later: 'ไว้ก่อน', closer: 'เดินเข้าไปใกล้เทอร์บอทอีกนิด' },
             en: { talk: 'Talk to', next: 'Next', close: 'Close', later: 'Not now', closer: 'Walk a little closer to TurBot' } }
  }
};

// Zoomy Fox's kart, the same build as his race kart in familycraft-home/race.html makeKart('crate') (owner 2026-11-27: "the fox's kart
// should look like the one in the race game"): plank floor, slatted crate sides, red felt nose with yellow lamps, teal seat, a slat
// tail board over a red-and-yellow striped bumper, two exhaust pipes, small front wheels and big back wheels with yellow hubs.
// It is built as three assemblies (frame, wheels, rear) so the quest can show them as a ghost and fit them one by one.
const canvasTex = (draw, rx = 1, ry = 1) => { const c = document.createElement('canvas'); c.width = c.height = 16; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; };
const plankTex = (rx, ry) => canvasTex(g => { g.fillStyle = '#D9A066'; g.fillRect(0, 0, 16, 16); g.fillStyle = '#E4B27A'; g.fillRect(2, 1, 5, 2); g.fillRect(9, 9, 4, 2); g.fillStyle = '#9A6436'; [3, 7, 11, 15].forEach(y => g.fillRect(0, y, 16, 1)); [[5, 0], [12, 4], [3, 8], [10, 12]].forEach(([x, y]) => g.fillRect(x, y, 1, 3)); }, rx, ry);
export function crateKart(){
  const g = new THREE.Group(), parts = { frame: new THREE.Group(), wheels: new THREE.Group(), rear: new THREE.Group() }; let cur = parts.frame; g.add(parts.frame, parts.wheels, parts.rear); g.userData.parts = parts;
  const tm = map => new THREE.MeshStandardMaterial({ map, roughness: .85 }), felt = c => clay(c, { roughness: .95 });
  const floor = tm(plankTex(1, 1.5)), slat = tm(plankTex(1.4, .6)), dk = clay('#4a3020'), wood = clay('#A5622B'), yel = felt('#F2B705'), red = felt('#D8343A'), teal = felt('#178F8A'), steel = clay('#8E99A4', { roughness: .45, metalness: .3 }), rim = clay('#5E6872');
  const stripe = tm(canvasTex(c => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++){ c.fillStyle = ((x + y) >> 2) % 2 ? '#E5484D' : '#FFC94D'; c.fillRect(x, y, 1, 1); } }, 3, 1));
  const box = (w, h, d, m, x, y, z) => { const e = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); e.position.set(x, y, z); e.castShadow = e.receiveShadow = true; cur.add(e); return e; };
  const cyl = (r, h, m, x, y, z, ax) => { const e = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 14), m); if (ax === 'z') e.rotation.x = Math.PI / 2; e.position.set(x, y, z); e.castShadow = true; cur.add(e); return e; };
  box(1.5, .3, 2.7, floor, 0, .5, 0);                                                        // plank floor
  box(.2, .62, 2.2, slat, -.76, .94, .1); box(.2, .62, 2.2, slat, .76, .94, .1);             // slatted crate sides
  box(1.1, .4, .8, red, 0, .6, -1.45); box(.8, .24, .3, felt('#B93A3F'), 0, .56, -1.95); box(1.6, .2, .2, wood, 0, .44, -1.82);   // felt nose and wooden bumper
  [-.3, .3].forEach(x => {                                                                   // headlamps: two round toy lamps sitting on the hood, looking forward
    cyl(.135, .16, dk, x, .93, -1.56, 'z');                                                   // housing
    const rimg = new THREE.Mesh(new THREE.TorusGeometry(.12, .03, 8, 20), clay('#F2B705')); rimg.position.set(x, .93, -1.645); cur.add(rimg);   // yellow rim
    const lens = new THREE.Mesh(new THREE.SphereGeometry(.1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#FFF6C8', emissive: '#FFE58A', emissiveIntensity: .55, roughness: .25 }));
    lens.rotation.x = -Math.PI / 2; lens.scale.y = .45; lens.position.set(x, .93, -1.64); cur.add(lens);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(.025, 8, 6), new THREE.MeshBasicMaterial({ color: '#FFFFFF' })); glint.position.set(x - .035, .965, -1.685); cur.add(glint); });
  box(.9, .2, .8, teal, 0, .74, .3); box(1, .56, .16, slat, 0, 1.1, .8);                     // seat and back rest
  box(1.34, .36, .2, slat, 0, 1.06, -.86); box(1.4, .08, .26, dk, 0, 1.26, -.86);          // dashboard across the front, so the wheel has something to stand on
  const ink = clay('#2E2118'), top = new THREE.Vector3(0, 1.42, -.36), foot = new THREE.Vector3(0, 1.1, -.78), v = top.clone().sub(foot);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(.055, .065, v.length(), 10), dk); col.position.copy(foot).addScaledVector(v, .5); col.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); col.castShadow = true; cur.add(col);
  const sw = new THREE.Group(), ring = new THREE.Mesh(new THREE.TorusGeometry(.25, .055, 8, 18), ink), hubm = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .06, 12), ink), spoke = new THREE.Mesh(new THREE.BoxGeometry(.46, .06, .05), ink);
  hubm.rotation.x = Math.PI / 2; sw.add(ring, hubm, spoke); sw.position.copy(top); sw.rotation.x = -.62; cur.add(sw);   // wheel sits square on the end of its column
  cur = parts.wheels;
  const tread = tm(canvasTex(c => { c.fillStyle = '#2e2a28'; c.fillRect(0, 0, 16, 16); c.fillStyle = '#1d1a19'; for (let x = 0; x < 16; x += 4) c.fillRect(x, 0, 2, 16); }, 4, 1));
  const hub = tm(canvasTex(c => { c.fillStyle = '#4a3020'; c.fillRect(0, 0, 16, 16); c.fillStyle = '#3a2416'; c.beginPath(); c.arc(8, 8, 7, 0, 7); c.fill(); c.fillStyle = '#F5C21B'; c.beginPath(); c.arc(8, 8, 4, 0, 7); c.fill(); c.fillStyle = '#D99A0B'; c.fillRect(7, 7, 2, 2); }));
  [[-1.03, -1.02, .42, .38], [1.03, -1.02, .42, .38], [-1.13, .98, .56, .5], [1.13, .98, .56, .5]].forEach(([x, z, r, w]) => { const geo = new THREE.CylinderGeometry(r, r, w, 20); geo.rotateZ(Math.PI / 2);
    const m = new THREE.Mesh(geo, [tread, hub, hub]); m.position.set(x, r, z); m.castShadow = true; cur.add(m); });
  cur = parts.rear;
  box(1.72, .62, .2, slat, 0, .94, 1.24); box(1.72, .14, .16, dk, 0, 1.3, 1.22);             // tail board and its rail
  box(1.9, .46, .16, stripe, 0, .62, 1.42);                                                  // striped bumper
  cyl(.15, .1, yel, -.7, .62, 1.52, 'z'); cyl(.15, .1, yel, .7, .62, 1.52, 'z');             // tail lamps
  [-.34, .34].forEach(x => { cyl(.13, .5, steel, x, .36, 1.52, 'z'); cyl(.16, .1, rim, x, .36, 1.76, 'z'); });   // exhaust pipes
  g.scale.setScalar(TUNING.fox.kartScale); return g;
}
// Uncle Beaver's workshop: a small wooden hut on a stone base with a rope-tied roof, built as three assemblies (floor, walls, roof) so his quest
// can show them as a ghost and fit them one by one (like the fox's kart)
export function workshop(){
  const g = new THREE.Group(), parts = { floor: new THREE.Group(), walls: new THREE.Group(), roof: new THREE.Group() }; g.add(parts.floor, parts.walls, parts.roof); g.userData.parts = parts; let cur = parts.floor;
  const oak = clay('#C98B5A'), oakD = clay('#8A5A34'), stone = clay('#A9B0B8'), stoneD = clay('#7E8792'), rope = clay('#D9B27A'), roofC = clay('#E5484D'), sun = clay('#FFC94D');
  const box = (w, h, d, m, x, y, z, ry = 0) => { const e = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); e.position.set(x, y, z); e.rotation.y = ry; e.castShadow = e.receiveShadow = true; cur.add(e); return e; };
  for (let i = 0; i < 5; i++) box(2.2, .14, .4, i % 2 ? oak : oakD, 0, .07, -.84 + i * .42);                      // plank floor
  cur = parts.walls;
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => box(.42, .5, .42, b < 0 ? stone : stoneD, a * .9, .39, b * .8));   // stone corner footings
  [[-1, 1], [1, 1]].forEach(([a]) => box(.16, 1.5, .16, oakD, a * .9, 1.35, -.8)); [[-1], [1]].forEach(([a]) => box(.16, 1.5, .16, oakD, a * .9, 1.35, .8));   // posts
  box(1.96, .9, .1, oak, 0, 1.05, -.86); box(.1, .9, 1.6, oak, -.92, 1.05, 0); box(.1, .9, 1.6, oak, .92, 1.05, 0);     // back and side walls
  box(1.6, .24, .5, oakD, 0, .86, .5);                                                                                 // workbench
  cur = parts.roof;
  [-1, 1].forEach(sd => { const r = box(2.4, .12, 1.15, roofC, 0, 2.22, sd * .5); r.rotation.x = sd * .5; });       // red gable roof
  [-.7, 0, .7].forEach(x => { const t = new THREE.Mesh(new THREE.TorusGeometry(.13, .04, 6, 14), rope); t.position.set(x, 2.5, 0); t.rotation.y = Math.PI / 2; t.castShadow = true; cur.add(t); });   // rope ties on the ridge
  const sign = box(1, .36, .06, sun, 0, 1.9, .92); sign.rotation.x = -.1;                                              // sign board
  // porch lantern on the front post: it comes with the roof, so the finished home lights its door (design/npc-plots, Beaver A)
  box(.06, .06, .26, oakD, .9, 1.78, .95); box(.2, .05, .2, oakD, .9, 1.68, 1.05);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(.1, 14, 10), new THREE.MeshStandardMaterial({ color: '#FFF1CF', emissive: '#FFC94D', emissiveIntensity: .8, roughness: .4 })); lamp.position.set(.9, 1.55, 1.05); lamp.scale.y = 1.25; cur.add(lamp);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(.13, .1, 12), oakD); cap.position.set(.9, 1.71, 1.05); cap.castShadow = true; cur.add(cap);
  g.scale.setScalar(.75); return g;
}
const PROPS = { kart: crateKart, workshop };
/* a room adds its own islander (def) and their props at build time, so this engine part stays free of any one game (the Fishy Cat: home.js) */
// recorded lines: an islander with voiceLangs has them only in those languages (other languages keep the typed blips)
export const voiced = def => !!(def && def.voice) && (!def.voiceLangs || def.voiceLangs.includes(i18n.lang));
// one recorded line outside the talk card (shop panels, goodbyes): clip = '<key>' -> <def.voice><key>-<lang>.mp3; a new line cuts the last
let shopClip = null;
export function npcSay(g, def, clip){ if (shopClip){ shopClip.pause(); shopClip = null; } if (!clip || !voiced(def) || !(g && g.sound && g.sound.on)) return; const a = shopClip = new Audio(def.voice + clip + '-' + i18n.lang + '.mp3'); a.volume = .95; a.play().catch(() => {}); }
export function registerNpc(def, props = {}){ NPCS[def.id] = def; Object.assign(PROPS, props); }
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };

export class Npcs {
  constructor(game){
    this.g = game; this.list = []; this.talking = null; this.near = null; this.audio = null; this.result = null;
    this.btn = { hidden: true };   // the on-screen Talk button is gone (owner, 2026-11-26): tap the islander or the bubble over their head
    // a tap or click on an islander's body talks to them; it is checked before the world gets the press
    game.canvas.addEventListener('pointerdown', e => { const n = this.hit(e.clientX, e.clientY); if (!n || this.talking) return; e.stopImmediatePropagation(); e.preventDefault(); this.tryTalk(n); }, true);
    addEventListener('resize', () => this.fitBust());   /* a turned phone or a resized window: the bust is fitted again */
    addEventListener('keydown', e => { if (e.code === 'KeyE' && this.near && !this.talking && !this.g.talking && !this.g.cardHeld?.() && !(e.target.closest && e.target.closest('input,textarea'))) this.talk(this.near); if (e.code === 'Escape' && this.talking && !this.frameEl && !this.talking.fixedDialogue) this.end(); });
    addEventListener('message', e => { if (e.origin !== location.origin || !e.data) return; if (e.data.type === 'fc-race-result') this.result = e.data; if (e.data.type === 'fc-game-back') this.closeGame();
      if (e.data.type === 'fc-bridge-result' && this.onBridge) this.onBridge(e.data);   // paid by the island's beaver quest, never from msg.coins, and kept apart from the fox's race result
      if (e.data.type === 'fc-track' && typeof e.data.e === 'string') this.g.track(e.data.e, e.data.d || {}); });
  }
  // x, z are cells; face is the yaw the host looks along when nobody is near; the prop stands to the host's left
  async add(id, x, z, { face = 0, prop = null, propFace } = {}){
    const def = NPCS[id], W = this.g.world; if (!def) return null;
    await boot.later();   /* helpers load after the island is playing, one at a time (start-up speed, 2026-12-02) */
    const m = (def.ready === false ? null : def.file ? await loadCharacter(def) : flatNpc(def)) || (def.standIn ? def.standIn(def.size) : null); if (!m) return null;   /* no 3D model yet: his portrait stands in as a flat cut-out; ready:false or a failed GLB: the stand-in (Fishy Cat) */
    const p = new THREE.Vector3(W.wx(x), Math.max(W.top(x, z), 1), W.wx(z)); m.position.copy(p); m.rotation.y = face; this.g.scene.add(m);
    const n = { def, m, p, home: face, face, anim: new Animator(this.g.scene), tag: el('button', 'npc-tag'), t: 0 }; n.tag.style.setProperty('--c', def.color || '#B57A4E');   /* torn-paper name tag in the host's main colour, white text (owner pick 2026-12-15, css/tags.css) */ n.tag.onclick = () => this.talking || this.tryTalk(n);
if (PROPS[def.prop]){ const k = PROPS[def.prop](), c = prop || [x + 2, z]; k.position.set(W.wx(c[0]), Math.max(W.top(Math.round(c[0]), Math.round(c[1])), 1), W.wx(c[1]));   /* c may be fractional (Beaver's hut sits on the deck half a cell in) */ k.rotation.y = (propFace ?? face) + Math.PI; this.g.scene.add(k); n.prop = k; }   // the kart's nose is its -z end
    document.body.appendChild(n.tag); this.list.push(n); return n;
  }
  // screen rectangle of an islander (feet to a little above the head), for taps
  hit(sx, sy){ const v = new THREE.Vector3(), cam = this.g.camera; for (const n of this.list){ if (n.hidden) continue; v.set(n.p.x, n.p.y, n.p.z).project(cam); if (v.z > 1) continue; const fx = (v.x * .5 + .5) * innerWidth, fy = (-v.y * .5 + .5) * innerHeight;
      v.set(n.p.x, n.p.y + n.def.size * 1.05, n.p.z).project(cam); const ty = (-v.y * .5 + .5) * innerHeight, h = fy - ty, w = h * .42; if (sx > fx - w && sx < fx + w && sy > ty - h * .1 && sy < fy + h * .05) return n; } return null; }
  tryTalk(n){ if (this.g.player.down || this.g.player.mode === 'boat' || this.g.talking && !this.talking) return;   /* a mini-game (battery bench, circuit) is open: no dialog on top of it */ const P = this.g.player.body, d = Math.hypot(P.x - n.p.x, P.z - n.p.z); if (d < TUNING.npc.talkRange + 1.2) this.talk(n); else { this.g.sound.play('pop'); this.g.hud.say(this.w(n, 'closer'), 2500); } }
  hide(n, off){ n.hidden = off; n.m.visible = !off; if (off){ n.tag.style.display = 'none'; if (this.talking === n) this.end(); } }
  /* every host calls out once as you walk into range (a plain sign at the top of the screen, owner pick B 2026-12-09),
     and only again after you have left the range and come back */
  greet(n, d){
    const N = TUNING.npc, L = n.def.near && n.def.near[i18n.lang]; if (!L || !L.length) return;
    if (d >= N.noticeRange + .5){ n.greeted = false; return; }   /* a half-cell margin so standing on the edge never re-greets */
    if (n.greeted || d >= N.noticeRange || this.talking) return;
    n.greeted = true; let k = Math.floor(Math.random() * L.length); if (L.length > 1 && k === n.greetK) k = (k + 1) % L.length; n.greetK = k;
    this.g.hud.say(n.def[i18n.lang] + ': ' + L[k], (N.greetSec ?? 3) * 1000, { plain: true });
  }
  w(n, k, v){ let s = n.def.words[i18n.lang][k] || k; for (const a in v || {}) s = s.replace('{' + a + '}', v[a]); return s; }
  // the top HUD plates a 3D name tag must not draw over; re-measured twice a second (they move when the map tucks or the guest chip shows)
  hudRects(dt){ if ((this.hudT = (this.hudT || 0) - dt) > 0 && this.hudR) return this.hudR; this.hudT = .5;
    this.hudR = [...document.querySelectorAll('#pcard,#coins,#stars,#clock,#set,#gear,#togChip,.mm-mini,.mm-tucked')].filter(e => !e.hidden && getComputedStyle(e).display !== 'none').map(e => e.getBoundingClientRect()).filter(r => r.width && r.height); return this.hudR; }   /* fixed plates have no offsetParent */
  update(dt, t){
    if (this.g.player.down && this.talking?.def.id === 'walrus') this.end();
    this.hudRects(dt);   // one re-measure per frame at most, shared by every tag
    const P = this.g.player.body, unavailable = this.g.player.down || this.g.player.mode === 'boat', v = new THREE.Vector3(); let near = null;
    for (const n of this.list){ if (n.hidden) continue;
      const dx = P.x - n.p.x, dz = P.z - n.p.z, d = unavailable ? Infinity : Math.hypot(dx, dz), close = d < TUNING.npc.talkRange && Math.abs(P.y - n.p.y) < 2;
      const want = d < TUNING.npc.noticeRange && !n.travel ? Math.atan2(dx, dz) : n.home;   /* n.travel: walking somewhere (the Fishy Cat between stops): he keeps facing his way */ let df = want - n.face; df = Math.atan2(Math.sin(df), Math.cos(df)); n.face += df * Math.min(1, dt * 6); n.m.rotation.y = n.face;
      if (d < .62 && d > 1e-4){ P.x = n.p.x + dx / d * .62; P.z = n.p.z + dz / d * .62; }
      if (!unavailable && n.prop && n.prop.visible){ const kx = P.x - n.prop.position.x, kz = P.z - n.prop.position.z, kd = Math.hypot(kx, kz), R = n.def.propR || .8; if (kd < R && kd > 1e-4){ P.x = n.prop.position.x + kx / kd * R; P.z = n.prop.position.z + kz / kd * R; } }
      n.t += dt; const wave = d < TUNING.npc.noticeRange && !this.talking && !n.travel && !n.def.still;
      this.greet(n, d);
      if (n.m.userData.standIn){ const b = n.m.children[0]; if (b) b.position.y = n.walking ? Math.abs(Math.sin(n.t * 9)) * .05 : Math.sin(n.t * 2) * .012; }   /* the stand-in has no bones: a hop while walking, a breath while standing */
      else if (!n.m.userData.flat && !n.def.ownAnim) n.anim.update(dt, { model: n.m, speed: n.walking ? (n.speed || 1.1) : 0, phase: n.t * 6, ground: true, vy: 0, action: wave ? { type: 'wave', t: n.t, dur: 99 } : null, hold: null, plainHands: true, face: n.face, t });
      if (n.def.still){ const N = TUNING.npc, r = Math.PI / 180, w = 2 * Math.PI * n.t / (N.swaySec || 3.2), seen = d < N.noticeRange && !this.talking ? 1 : 0;   /* whole-body idle: a slow side sway, and a little nod hello while someone is near */
        n.nod = (n.nod || 0) + (seen - (n.nod || 0)) * Math.min(1, dt * 3); n.m.rotation.order = 'YXZ'; n.m.rotation.z = Math.sin(w) * (N.swayDeg || 0) * r; n.m.rotation.x = n.nod * Math.max(0, Math.sin(w * 2)) * (N.nodDeg || 0) * r; }
      if (close && (!near || d < near.d)) near = { n, d };
      v.set(n.p.x, n.p.y + n.def.size + .45, n.p.z).project(this.g.camera); const on = v.z < 1 && !this.talking && d < 14;
      n.tag.style.display = on ? '' : 'none'; if (on){ const key = n.def[i18n.lang] + (close ? 1 : 0) + (n.note || ''); if (n.tagKey !== key){ n.tagKey = key; n.tag.innerHTML = '<i class="chat"><b></b></i><span class="nm">' + n.def[i18n.lang] + (n.note ? '<small>' + n.note + '</small>' : '') + '</span>';   /* n.note: a short line under the name (the Fishy Cat: on his way) */ n.tag.classList.toggle('near', close); } const tx = (v.x * .5 + .5) * innerWidth, ty = (-v.y * .5 + .5) * innerHeight; n.tag.style.transform = `translate(${tx}px,${ty}px) translate(-50%,-100%)`;
        if (n.tagW == null || n.tagKeyW !== n.tagKey){ n.tagKeyW = n.tagKey; n.tagW = n.tag.offsetWidth; n.tagH = n.tag.offsetHeight; }   /* measured once per text, not every frame */
        const hw = n.tagW / 2, hit = this.hudRects(0).some(r => tx + hw > r.left && tx - hw < r.right && ty > r.top && ty - n.tagH < r.bottom); n.tag.classList.toggle('under-hud', hit); }   /* a name tag never floats over the player card, coins, clock or map (bug 2026-12-17) */
    }
    this.near = near && !this.talking ? near.n : null;
  }
  // called after the follow camera has moved: while talking, lift the camera to a side view that holds both faces
  frame(dt){
    const n = this.talking; if (!n) return; const g = this.g, P = g.player.body, cam = g.camera;
    if (n.fixedDialogue) return;
    const mid = new THREE.Vector3((P.x + n.p.x) / 2, (P.y + n.p.y) / 2 + 1.15, (P.z + n.p.z) / 2), dx = n.p.x - P.x, dz = n.p.z - P.z, d = Math.hypot(dx, dz) || 1;
    const side = new THREE.Vector3(-dz / d, 0, dx / d); if (!this.side){ const a = mid.clone().addScaledVector(side, 4), b = mid.clone().addScaledVector(side, -4), ha = g.world.lineHit(mid, a), hb = g.world.lineHit(mid, b);
      this.side = (ha === null) !== (hb === null) ? (ha === null ? 1 : -1) : a.distanceToSquared(this.cam0) < b.distanceToSquared(this.cam0) ? 1 : -1; }   // the side with a clear view, else the nearer one
    // the dialogue card covers the lower part of the screen, so aim below the pair: they sit in the upper half;
    // a tall phone screen needs the camera further back to hold both characters
    const low = innerHeight < 500 ? 1.15 : .75, tall = innerWidth < innerHeight ? 1.75 : 1, want = mid.clone().addScaledVector(side, this.side * (3 + d * .45) * tall); want.y += .9; const at = mid.clone(); at.y -= low;
    this.camP.lerp(want, Math.min(1, dt * 3.5)); this.camAt.lerp(at, Math.min(1, dt * 5));
    cam.position.copy(this.camP); cam.lookAt(this.camAt); g.player.face = Math.atan2(dx, dz);
  }
  // cards: [{ face, text, note?, ok?, later?, onOk?, onLater? }] from the islander's quest; without cards Talk runs the islander's own challenge
  say(n, cards){ if (!this.talking) this.talk(n, cards); }
  talk(n, cards){
    const g = this.g; if (this.talking || g.player.down || g.player.mode === 'boat') return; this.cards = cards || (n.quest && n.quest.script()) || null; this.ci = 0; this.talking = n; g.talking = true; this.btn.hidden = true; this.side = 0; this.step = 0;
    this.cam0 = g.camera.position.clone(); this.camP = g.camera.position.clone(); this.camAt = new THREE.Vector3(g.player.body.x, g.player.body.y + 1, g.player.body.z);
    this.pick = { s: 0, l: 0 }; document.body.classList.add('talking'); g.music && g.music.theme && g.music.theme(TALK_SONGS[n.def.id]);   // the islander's own song while you talk g.player.mineUp && g.player.mineUp(); g.sound.play('pop'); g.track('npc_talk', { npc: n.def.id });
    const d = this.dlg = el('div', 'npc-dlg', `<img class="bust" alt=""><div class="card"><b class="who"></b><p class="line"></p><small class="note"></small><div class="pick"></div><div class="row"><button class="later"></button><button class="next"></button></div></div>`);
    if (n.showCard) d.className = 'bonebud-dialogue';
    const bust = d.querySelector('.bust'); bust.onerror = () => { bust.style.visibility = 'hidden'; }; bust.onload = () => { bust.style.visibility = ''; };   /* a missing face picture is hidden, never a broken image */
    d.querySelector('.who').textContent = n.def[i18n.lang]; d.querySelector('.later').textContent = this.w(n, 'later'); d.querySelector('.later').onclick = () => { const c = this.cards && this.cards[this.ci]; this.end(); c && c.onLater && c.onLater(); };
    d.querySelector('.next').onclick = () => this.next(); document.body.appendChild(d); this.show();
  }
  lines(){ const n = this.talking; return n.def.lines[i18n.lang](n.def.subjects[this.pick.s]); }
  // steps: 0 hello, 1 pick subject + level, 2 the dare (names the subject), 3 the rules, then the game
  show(){
    if (this.cards) return this.showCard();
    const n = this.talking, d = this.dlg, L = this.lines(), picking = this.step === 1, line = picking ? null : L[[0, 0, 1, 2][this.step]];
    d.querySelector('.bust').src = n.def.bust + (line ? line[0] : 'dare') + (n.def.ext || '.png'); d.querySelector('.next').textContent = this.w(n, this.step === 3 ? 'go' : 'next'); d.classList.toggle('picking', picking);
    const p = d.querySelector('.line'), box = d.querySelector('.pick'); clearInterval(this.tw); this.tw = null; box.innerHTML = '';
    if (picking){ this.voice(null); this.g.sound.npcStop && this.g.sound.npcStop(); p.style.minHeight = '0'; p.textContent = this.w(n, 'pick');
      const row = (label, list, key) => { const r = el('div', 'opts', `<small>${label}</small>`); list.forEach((o, i) => { const b = el('button', 'opt' + (this.pick[key] === i ? ' on' : '')); b.textContent = o[i18n.lang]; b.onclick = () => { this.pick[key] = i; this.g.sound.play('pop'); this.show(); }; r.appendChild(b); }); box.appendChild(r); };
      row(this.w(n, 'subject'), n.def.subjects, 's'); if (n.def.levels.length) row(this.w(n, 'level'), n.def.levels, 'l'); return; }
    this.voice(line[1]); const txt = line[2]; let k = 0; this.fitLine(p, txt); this.fitBust(); this.full = txt; this.blips(n, txt, 28, !!line[1]);
    this.tw = setInterval(() => { k++; p.textContent = txt.slice(0, k); if (k >= txt.length){ clearInterval(this.tw); this.tw = null; } }, 28);
  }
  typeCard(p, c, rec){   /* types the line; the note keeps its room while the line types, so the card (and the bust on it) never jumps */
    clearInterval(this.tw); const n = this.talking, txt = this.full = c.text; let k = 0; const nt = this.dlg.querySelector('.note'); this.note = nt.textContent = c.note || ''; nt.style.visibility = 'hidden'; this.fitLine(p, txt); this.fitBust(); if (n && n.def) this.blips(n, txt, 24, rec);
    this.tw = setInterval(() => { k++; p.textContent = txt.slice(0, k); if (k >= txt.length){ clearInterval(this.tw); this.tw = null; nt.style.visibility = ''; } }, 24);
  }
  showCard(){
    const n = this.talking, d = this.dlg, c = this.cards[this.ci], last = this.ci === this.cards.length - 1, p = d.querySelector('.line');
    if (n.showCard) return n.showCard(this, c, last);
    const src = c.bust || (!n.def.bust ? '' : n.def.bust + ({ grin: 'smug', wow: 'shock', clap: 'laugh' }[c.face] || c.face || 'smug') + (n.def.ext || '.png')), bi = d.querySelector('.bust');   /* c.who / c.bust: another speaker on this card (the robots answer each other) */
    if (!src){ bi.removeAttribute('src'); bi.style.visibility = 'hidden'; } else if (bi.getAttribute('src') !== src) bi.src = src; d.querySelector('.who').textContent = c.who || n.def[i18n.lang]; d.classList.remove('picking'); d.querySelector('.pick').innerHTML = ''; d.querySelector('.note').textContent = '';
    d.querySelector('.next').textContent = last ? (c.ok || this.w(n, 'close')) : this.w(n, 'next'); const lt = d.querySelector('.later'); lt.style.visibility = last && c.later ? '' : 'hidden'; if (c.later) lt.textContent = c.later;
    const rec = !!(c.voice && voiced(n.def)); this.voice(rec ? c.voice + '-' + i18n.lang : null); n.quest && n.quest.onCard && n.quest.onCard(this.ci);
    this.typeCard(p, c, rec);
    const required = c.choices?.some(choice => choice.choose) || false;
    d.classList.toggle('npc-answers', !!c.choices);
    d.classList.toggle('npc-answer-required', required);
    if (!c.choices) return;
    const pick = d.querySelector('.pick'), opts = el('div', 'opts');
    for (const choice of c.choices){
      const item = el(choice.choose ? 'button' : 'div', 'opt' + (choice.correct ? ' on' : ''));
      if (choice.icon) item.innerHTML = choice.icon;
      const label = document.createElement('span');
      label.textContent = choice.label;
      item.append(label);
      if (choice.choose){
        item.type = 'button';
        item.onclick = () => choice.choose();
      }
      opts.append(item);
    }
    pick.append(opts);

  }
  // the panel is sized to the whole line before the typewriter starts: no empty band, and no jump while the words appear
  fitLine(p, txt){ p.style.minHeight = '0'; p.textContent = txt; p.style.minHeight = p.offsetHeight + 'px'; p.textContent = ''; }
  /* the bust stands behind the card (css/npc.css --bustH x def.bustScale): its bottom is tucked behind the card by the CSS margin (TUCK px at least); a tall card
     (a note line, a narrow screen) slides it further down so the top of the tallest hat or ear keeps GAP px of sky, and only when that would hide more than
     MAXTUCK of the picture is it drawn smaller. Same rule for every islander, so they all sit the same way */
  fitBust(){ const d = this.dlg, n = this.talking; if (!d || !n || !d.querySelector('.card')) return;   /* Bone Bud's counter (bonebud-lectern.js) lays out its own bust */ const b = d.querySelector('.bust'), GAP = 14, MAXTUCK = .42;
    b.style.setProperty('--bs', n.def.bustScale || 1); b.style.marginBottom = ''; b.style.height = '';
    const base = -parseFloat(getComputedStyle(b).marginBottom) || 0, h = b.offsetHeight, top = innerHeight - d.offsetHeight + d.querySelector('.card').offsetTop; if (!h) return;   /* layout boxes, not the slide-in transform */
    let tuck = Math.max(base, h + GAP - top); if (tuck > h * MAXTUCK){ const h2 = Math.max(60, (top - GAP) / (1 - MAXTUCK)); b.style.height = h2 + 'px'; tuck = h2 * MAXTUCK; }
    if (tuck !== base) b.style.marginBottom = -tuck + 'px'; }
  /* the islander's voice blips as the line types out (fx/voices.js, TUNING.npcVoice; owner 2026-12-16): heard only on this device; a line a recorded clip speaks gets just recordedMax blips. No voice (Fishy Cat meows instead): nothing */
  blips(n, txt, charMs, recorded){ const s = this.g.sound; s.npcLine && s.npcLine(n.def.id, txt, { charMs, recorded: !!(recorded && n.def.voice) }); }
  voice(clip){ if (this.audio){ this.audio.pause(); this.audio = null; } npcSay(null, null, null); if (!clip || !this.g.sound.on) return; const a = this.audio = new Audio(this.talking.def.voice + clip + '.mp3'); a.volume = .95; a.play().catch(() => {}); }
  next(){
    if (this.dlg?.classList.contains('npc-answer-required')) return;
    if (this.tw){ clearInterval(this.tw); this.tw = null; this.g.sound.npcStop && this.g.sound.npcStop(); this.dlg.querySelector('.line').textContent = this.full; if (this.cards) this.dlg.querySelector('.note').style.visibility = ''; return; }   // first tap finishes the line
    if (this.cards){ this.g.sound.play('pop'); const c = this.cards[this.ci]; if (this.ci < this.cards.length - 1){ this.ci++; return this.showCard(); }
      const more = c.onOk && c.onOk(); if (more && more.length){ this.cards = more; this.ci = 0; return this.showCard(); } return this.end(); }
    this.g.sound.play('pop'); if (this.step < 3){ this.step++; this.show(); return; }
    const n = this.talking, s = n.def.subjects[this.pick.s]; this.g.track('npc_challenge', { npc: n.def.id, theme: s.id, level: this.pick.l }); if (n.def.id === 'beaver') try{ localStorage.setItem('fc-band', s.id); }catch(e){} if (n.def.id === 'sing') this.g.track('fox_race_started', { subject: s.id, difficulty: this.pick.l, party_size: 1 }); this.openGame(n, s.id, this.pick.l);
  }
  // the host's game opens in a frame over the island; it starts at its own 3-2-1 (auto=1) and tells us the result
  openGame(n, theme, lv){
    this.voice(null); this.g.sound.npcStop && this.g.sound.npcStop(); this.dlg.remove(); this.dlg = null; this.result = null; this.g.music && this.g.music.stop();
    const back = new URL('back.html', location.href).href, f = this.frameEl = el('iframe', 'npc-game'); f.allow = 'autoplay; fullscreen';
    if (n.def.id === 'sing' || n.def.id === 'beaver') attachHostResults(f, n.def.id, i18n.lang, () => this.g.sound.play('star'));
    f.src = n.def.url ? n.def.url(n, theme) : n.def.game + '?auto=1&theme=' + theme + '&lv=' + lv + '&back=' + encodeURIComponent(back); document.body.appendChild(f); f.focus();
    // a close button on the overlay itself, outside the frame: the child can always leave, even if the game page never loads
    const x = this.closeEl = el('button', 'npc-game-x', '<svg viewBox="0 0 32 32"><path d="M9 9l14 14M23 9 9 23" stroke="#fff" stroke-width="4" stroke-linecap="round"/></svg>'); x.setAttribute('aria-label', this.w(n, 'close')); x.onclick = () => this.closeGame(); document.body.appendChild(x);
  }
  closeGame(){
    if (!this.frameEl) return; this.frameEl.remove(); this.frameEl = null; if (this.closeEl){ this.closeEl.remove(); this.closeEl = null; } const n = this.talking, r = this.result, g = this.g; this.end(); if (g.music && g.music.on && g.music.started) g.music.start();
    if (!r) return; const won = r.place === 1, more = n.quest && n.quest.result(r); if (more) setTimeout(() => this.say(n, more), 1200); g.track('npc_result', { npc: n.def.id, place: r.place, right: r.right, total: r.total, seconds: r.seconds, theme: r.theme, level: r.level });
    g.hud.say(this.w(n, won ? 'won' : 'lost') + ' · ' + this.w(n, 'right', { a: r.right, b: r.total }), 5000); g.sound.play(won ? 'star' : 'pop');
    if (won) g.particles.burst(new THREE.Vector3(n.p.x, n.p.y + 1.6, n.p.z), { color: '#ffc94d', shape: 'star', n: 16, speed: 3 });
  }
  end(){ this.stopSpeaker?.(); this.stopSpeaker = null; if (this.talking?.fixedDialogue && typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); this.voice(null); this.g.sound.npcStop && this.g.sound.npcStop(); clearInterval(this.tw); if (this.dlg){ this.dlg.remove(); this.dlg = null; } this.talking = null; this.g.talking = false; document.body.classList.remove('talking'); this.g.music && this.g.music.theme && this.g.music.theme(null); this.g.cam.inited = false; }
}
