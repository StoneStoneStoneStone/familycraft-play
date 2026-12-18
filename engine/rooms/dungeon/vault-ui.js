import { TUNING } from '../../data/tuning.js';

const drawings = {
  key: '<path fill="#FFC94D" fill-rule="evenodd" d="M19 3a8 8 0 1 1 0 16h-2L9 28H4v-5l3-3h4v-4l2-2a8 8 0 0 1 6-11Zm2 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"/>',
};

export function vaultIcon(kind){
  return `<svg class="vault-icon" viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="#3A1F08" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${drawings[kind]}</svg>`;
}

export function updateVaultHp(hp, value, max){
  if (hp.value === value && hp.max === max && hp.hasAttribute('value')) return;
  const previous = hp.value / hp.max;
  const ratio = value / max;
  const track = hp.parentElement;
  track.classList.toggle('vault-damage', ratio < previous);
  track.style.setProperty('--vault-hp', ratio * 100 + '%');
  hp.max = max;
  hp.value = value;
}

export function mountVault(){
  const root = document.body;
  root.classList.add('vault-ui');
  for (const [key, value] of Object.entries(TUNING.dungeonUi)){
    const property = key.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase());
    root.style.setProperty('--vault-' + property, key === 'clueScale' ? value : value + (key.endsWith('Ms') ? 'ms' : 'px'));
  }
}

export function journalDock({ left, bottom, width }, gap){
  return { left: left + 'px', top: bottom + gap + 'px', width: width + 'px' };
}

export function questId(room, fighting){
  if (room.fight === 'on' || room.fight === 'intro') return 'boss';
  if (room.fight === 'won') return 'won';
  if (fighting) return 'fight';
  if (room.bigDoor.open) return 'enter';
  if (room.key.carrier !== null) return 'door';
  if (room.keySpot.state.elapsed !== null) return 'grab';
  return room.lever.on ? 'plate' : 'find';
}

export function bubblePosition(x, y, w, h, width, height, obstacles, gap){
  for (const [left, top, side] of [[x-w/2,y-h-gap,'above'], [x+gap,y-h/2,'right'], [x-w-gap,y-h/2,'left']]){
    if (left < gap || top < gap || left+w+gap > width || top+h+gap > height) continue;
    if (obstacles.every(r => left+w+gap <= r.left || left-gap >= r.right ||
        top+h+gap <= r.top || top-gap >= r.bottom)) return { left, top, side };
  }
  return null;
}
