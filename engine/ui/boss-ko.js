import { i18n } from '../core/i18n.js';

export function showBossKO(choose){
  const root = document.createElement('div');
  root.className = 'boss-ko';
  document.body.append(root);
  let mode, clock;
  const t = key => i18n.t(key);
  root.onclick = event => {
    const action = event.target.closest('button')?.dataset.action;
    if (action) choose(action);
  };
  return {
    remove: () => root.remove(),
    update({ remaining, compact }){
      const help = remaining > 0;
      const next = compact ? 'clock' : help ? 'help' : 'solo';
      if (mode !== next){
        mode = next;
        root.classList.toggle('compact', compact);
        root.innerHTML = compact ?
          `<div class="counter"><button class="primary" data-action="open" aria-label="${t('koWait')}"></button></div>` :
          `<section class="counter ko">
            <img class="hero" src="img/ui/ko-dizzy.png" alt="">
            <article>
              <h1>${t(help ? 'koHelp' : 'koSolo')}</h1>
              <p>${help ? t('koTime') + ' <strong></strong>' : t('koDoor')}</p>
              <div class="actions">
                <button class="primary" data-action="${help ? 'wait' : 'retry'}">${t(help ? 'koWait' : 'koRetry')}</button>
                <button data-action="spawn">${t('koSpawn')}</button>
              </div>
            </article>
          </section>`;
        clock = root.querySelector('strong,[data-action=open]');
        root.querySelector('.primary').focus({ preventScroll: true });
      }
      if (clock){
        const seconds = Math.ceil(remaining);
        const time = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
        if (clock.textContent !== time) clock.textContent = time;
      }
    }
  };
}
