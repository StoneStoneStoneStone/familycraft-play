import { TUNING } from '../../data/tuning.js';

const drawings = {
  quest: '<g fill="#F5E6D3" stroke-width="2.5"><path d="M6 4h18c3 0 5 2 5 5v2h-5v10h3v3c0 3-2 5-5 5H9c-4 0-6-2-6-5v-3h5V11H3V9c0-3 1-5 3-5Z"/><ellipse cx="6" cy="7.5" rx="3" ry="3.5"/><path d="M9 29c3 0 4-3 4-5v-3h9"/><ellipse cx="23.5" cy="24.5" rx="3.5" ry="3.5"/></g><path stroke="#6BAF5D" stroke-width="3" d="m12 15 3 3 6-6"/>',
  compass: '<circle cx="16" cy="16" r="14" fill="#A96D32"/><circle cx="16" cy="16" r="10.5" fill="#2FB39E"/><path fill="#F5E6D3" d="m9 23 4-10 10-4-4 10Z"/><path fill="#E5484D" d="m13 13 10-4-4 10Z"/>',
  lock: '<path fill="none" stroke-width="4" d="M10 14V9a6 6 0 0 1 12 0v5"/><rect fill="#FFC94D" x="5" y="12" width="22" height="16" rx="4"/><path d="M16 18v5"/>',
  lever: '<path fill="#A96D32" d="M3 23h26v5H3Z"/><path fill="#B57A4E" d="m10 23 11-16 4 3-9 13Z"/><path fill="#2FB39E" d="m19 7 4-4 5 4-4 5Z"/>',
  key: '<path fill="#FFC94D" fill-rule="evenodd" d="M19 3a8 8 0 1 1 0 16h-2L9 28H4v-5l3-3h4v-4l2-2a8 8 0 0 1 6-11Zm2 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"/>',
  swords: '<path fill="#F5E6D3" d="m4 3 7 2 13 15-4 4L5 11Z"/><path fill="#FFC94D" d="m17 23 6-6 2 2-2 2 5 5-2 2-5-5-2 2Z"/><path fill="#F5E6D3" d="m28 3-7 2L8 20l4 4L27 11Z"/><path fill="#FFC94D" d="m15 23-6-6-2 2 2 2-5 5 2 2 5-5 2 2Z"/>',
  boss: '<path fill="#F5E6D3" d="M5 15a11 11 0 1 1 22 0q0 5-5 7v5H10v-5q-5-2-5-7Z"/><path fill="#3A1F08" d="m8 12 6 3v3H9Zm16 0-6 3v3h5Zm-9 8h2v2h-2Z"/><path d="M14 24v3m4-3v3"/>',
  check: '<path fill="none" stroke-width="4" d="m6 16 7 7L26 9"/>'
};

export const toastIcon = { dunLocked: 'lock', dunLever: 'lever', dunKey: 'key', dunFight: 'swords' };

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
  document.getElementById('hint').classList.add('vault-frame');
  for (const [key, value] of Object.entries(TUNING.dungeonUi)){
    const property = key.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase());
    root.style.setProperty('--vault-' + property, value + (key.endsWith('Ms') ? 'ms' : 'px'));
  }
  const toast = document.createElement('div');
  toast.className = 'hud vault-frame vault-toast';
  toast.setAttribute('role', 'status');
  const copy = document.createElement('span');
  toast.append(copy);
  root.append(toast);
  let timer;
  return (kind, text) => {
    toast.querySelector('svg')?.remove();
    toast.insertAdjacentHTML('afterbegin', vaultIcon(toastIcon[kind]));
    toast.dataset.kind = kind;
    copy.textContent = text;
    clearTimeout(timer);
    timer = setTimeout(() => {
      delete toast.dataset.kind;
      copy.textContent = '';
    }, kind === 'dunKey' ? TUNING.dungeonUi.keyToastMs : TUNING.dungeonUi.toastMs);
  };
}
