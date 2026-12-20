// The bait row (owner pick B, 2026-12-20, design/economy/bait-picker-mockup.png; wood look like the hotbar): four slots over the hotbar
// while a fishing rod is in the hand: none · worm · shrimp · glow, each with how many are in the bag. The child picks the bait; the game
// no longer puts the dearest one on by itself. The pick is kept on this device (fc-bait); buying a bait at the Fishy Cat picks it;
// when the picked bait runs out, the row goes back to "none" (no bait is ever used without the child choosing it).
import { store } from '../core/core.js';
import { i18n } from '../core/i18n.js';
import { iconOf } from './hud.js';
export const BAIT_KINDS = ['worm', 'shrimp', 'glow'];
const KEY = 'fc-bait';
i18n.add({ th: { bait_none: 'ไม่ใส่', bait_row: 'เลือกเหยื่อ' }, en: { bait_none: 'None', bait_row: 'Pick bait' } });
export const pickedBait = () => { const k = store.get(KEY, 'none'); return BAIT_KINDS.includes(k) ? k : 'none'; };
export const pickBait = k => store.set(KEY, BAIT_KINDS.includes(k) ? k : 'none');
// the bait the next cast uses: the pick while the bag still holds one, else none (and the pick is cleared)
export function baitInUse(inv){ const k = pickedBait(); if (k === 'none') return 'none'; if (inv.count('bait_' + k) > 0) return k; pickBait('none'); return 'none'; }
export class BaitRow {
  constructor(game){
    this.g = game; this.on = false; this.sig = '';
    const el = this.el = document.createElement('div'); el.id = 'baitRow'; el.className = 'hud'; el.setAttribute('role', 'radiogroup'); document.body.appendChild(el);
    el.addEventListener('pointerdown', e => { const b = e.target.closest('button[data-k]'); if (!b) return; e.preventDefault(); e.stopPropagation(); if (b.disabled || this.locked) return game.sound.play('no');
      pickBait(b.dataset.k); game.sound.play('pop'); this.sig = ''; this.draw(); game.room?.fishing?.baitPicked?.(); });
    this.offInv = game.bus.on('inv', () => { this.sig = ''; });
    i18n.onChange(() => { this.sig = ''; });
  }
  // called every frame by fishing.js: shown while a rod is held and nothing covers the screen
  /* locked while the line is out: the bait on the hook was chosen at the cast (GPT review 2026-12-20: picking "none" mid-cast still used the shrimp) */
  show(on, locked = false){ if (on !== this.on){ this.on = on; this.el.classList.toggle('on', on); } if (locked !== this.locked){ this.locked = locked; this.el.classList.toggle('locked', locked); } if (on) this.draw(); }
  draw(){
    const I = this.g.inv, now = baitInUse(I), counts = BAIT_KINDS.map(k => I.count('bait_' + k)), sig = now + counts.join() + i18n.lang;
    if (sig === this.sig) return; this.sig = sig;
    this.el.setAttribute('aria-label', i18n.t('bait_row'));
    this.el.innerHTML = `<button data-k="none" class="bslot none${now === 'none' ? ' on' : ''}" role="radio" aria-checked="${now === 'none'}"><span>${i18n.t('bait_none')}</span></button>` +
      BAIT_KINDS.map((k, i) => `<button data-k="${k}" class="bslot${now === k ? ' on' : ''}" role="radio" aria-checked="${now === k}" aria-label="${i18n.t('bait_' + k)}"${counts[i] ? '' : ' disabled'}>${iconOf('bait_' + k)}<b class="n">${counts[i]}</b></button>`).join('');
  }
  dispose(){ this.offInv?.(); this.el.remove(); }
}
