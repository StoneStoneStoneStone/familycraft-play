// The board that opens when you touch the warp cube (owner pick B, 2026-12-10; css/warp-board.css).
// For now there is one cube per island, so Travel is locked ("no other cubes yet"); Save spot makes this cube your respawn point.
// Later, unlocking islands or finding more cubes fills Travel with destinations.
import { i18n } from '../core/i18n.js';
import { TUNING } from '../data/tuning.js';

const WORDS = {
  th: { name: 'ลูกบาศก์วาร์ป', travel: 'เดินทาง', locked: 'ยังไม่มีที่อื่น', save: 'เซฟจุดเกิด', savedBtn: 'เกิดที่นี่', leave: 'ออก', toast: 'เซฟจุดเกิดแล้ว!', close: 'ปิด' },
  en: { name: 'Warp Cube', travel: 'Travel', locked: 'No other cubes yet', save: 'Save spot', savedBtn: 'Saved here', leave: 'Leave', toast: 'Respawn spot saved!', close: 'Close' }
};
const ICON = n => new URL(`../../img/ui/warp/${n}.png`, import.meta.url).href;

export class WarpBoard {
  constructor(game, { onSave, onClose } = {}){
    this.g = game; this.onSave = onSave; this.onClose = onClose; this.isOpen = false; this.saved = false;
    const el = this.el = document.createElement('div'); el.className = 'warp-board'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.hidden = true;
    el.innerHTML = `<div class="wb-panel"><img class="wb-crest" alt="" src="${ICON('crest')}"><div class="wb-name"></div><button class="wb-x" type="button"></button>
      <div class="wb-cards">
        <div class="wb-card off"><img alt="" src="${ICON('ic-travel')}"><span class="t wb-travel"></span><span class="wb-chip wb-locked"></span></div>
        <div class="wb-card sun wb-savecard"><img alt="" src="${ICON('ic-save')}"><button class="wb-btn go wb-save" type="button"></button></div>
        <div class="wb-card"><img alt="" src="${ICON('ic-leave')}"><button class="wb-btn wb-leave" type="button"></button></div>
      </div></div><div class="wb-toast"></div>`;
    const $ = s => el.querySelector(s); this.$ = $;
    $('.wb-x').onclick = () => this.close(); $('.wb-leave').onclick = () => this.close();
    $('.wb-save').onclick = () => { if (this.saved) return; this.saved = true; this.paint(); this.onSave && this.onSave(); this.toast(); };
    el.addEventListener('pointerdown', e => e.stopPropagation());
    document.body.appendChild(el);
  }
  w(k){ return (WORDS[i18n.lang] || WORDS.th)[k]; }
  paint(){ const $ = this.$, s = this.saved;
    $('.wb-name').textContent = this.w('name'); $('.wb-travel').textContent = this.w('travel'); $('.wb-locked').textContent = this.w('locked');
    $('.wb-save').textContent = this.w(s ? 'savedBtn' : 'save'); $('.wb-leave').textContent = this.w('leave'); $('.wb-x').setAttribute('aria-label', this.w('close'));
    $('.wb-savecard').classList.toggle('sun', !s); $('.wb-savecard').classList.toggle('done', s); }
  /* saved: this cube is already the player's respawn point */
  open(saved){
    if (this.isOpen) return; this.isOpen = true; this.saved = !!saved; this.paint(); this.$('.wb-toast').classList.remove('on');
    document.body.style.setProperty('--warp-blur', (TUNING.warpCube.blurPx ?? 3) + 'px');
    this.el.hidden = false; document.body.classList.add('warping'); this.g.talking = true; this.g.sound.play('pop');
    requestAnimationFrame(() => requestAnimationFrame(() => this.el.classList.add('open')));
    this.key = e => { if (e.key === 'Escape') this.close(); }; addEventListener('keydown', this.key);
  }
  toast(){ const t = this.$('.wb-toast'); t.textContent = this.w('toast'); t.classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => t.classList.remove('on'), 2200); }
  close(){
    if (!this.isOpen) return; this.isOpen = false; this.el.classList.remove('open'); document.body.classList.remove('warping'); this.g.talking = false;
    removeEventListener('keydown', this.key); this.g.sound.play('pop'); setTimeout(() => { if (!this.isOpen) this.el.hidden = true; }, 240); this.onClose && this.onClose();
  }
  dispose(){ this.close(); this.el.remove(); }
}
