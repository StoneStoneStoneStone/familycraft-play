import { createResultCard } from './result-card.js';

function control(button,run = () => button.click()){
  if (!button) return null;
  return {label:button.getAttribute('aria-label') || button.textContent.trim(),run};
}

function raceResult(doc,card,source,lang){
  const find = selector => source.querySelector(selector);
  const title = find('#rTitle')?.textContent;
  if (!title || !find('#again')) return false;
  const details = doc.createElement('div');
  details.className = 'resultCardDetails resultCardRaceDetails';
  for (const selector of ['#rFace','#rScore','#rSub','.norew','#skills','.hsbox','.note']){
    const content = find(selector)?.cloneNode(true);
    if (!content) continue;
    content.removeAttribute('id');
    details.append(content);
  }
  const reward = [...source.querySelectorAll('#rew > div')].map(item => item.textContent.trim()).join(' · ');
  const back = find('#backBtn');
  const replay = control(find('#again'));
  card.show({lang,title,details,reward:reward ? {label:reward} : null,
    primary:back && !back.hidden ? control(back) : replay,
    extra:back && !back.hidden ? [replay] : []});
  return true;
}

function bridgeResult(card,source,lang,onStar,resume){
  const title = source.querySelector('.bribbon')?.textContent.trim();
  const rows = [...source.querySelectorAll('.bres .rs')];
  const replay = control(source.querySelector('.breplay'));
  const back = control(source.querySelector('.bisl'));
  if (!title || rows.length !== 3 || !replay || !back) return false;
  const next = control(source.querySelector('.bshelf .bgo:not(.breplay)'));
  const album = source.querySelector('.bshelf .balb');
  const wage = source.querySelector('.bpay b')?.textContent.trim();
  const stars = rows.map((row,index) => ({
    earned:row.classList.contains('got'),
    label:row.querySelector('.why')?.textContent.trim() || (lang === 'en' ? 'Star ' : 'ดาว ') + (index+1)
  }));
  card.show({lang,title,stars,animate:!resume,onStar,
    reward:wage ? {label:lang === 'en' ? 'Coins ' + wage : 'เหรียญ ' + wage,icon:source.querySelector('.bpay svg')?.outerHTML} : null,
    primary:next ?? replay,back,
    extra:[...(next ? [replay] : []),...(album ? [control(album,() => {
      card.close();
      album.click();
    })] : [])]});
  // The shared card plays the earned-star chimes. The original end-of-job fanfare still runs.
  source.querySelector('.bbigs')?.remove();
  return true;
}

// The hosted games are mounted as separate same-origin pages. Keep their results
// and button handlers as the source of truth and replace only their presentation.
export function attachHostResults(frame,host,lang,onStar){
  frame.addEventListener('load',() => {
    const doc = frame.contentDocument;
    if (!doc?.body) return;
    const race = host === 'sing';
    const resultLang = race ? 'th' : lang;
    const sourceRoot = doc.querySelector(race ? '#end' : '#bui, #ui');
    if (!sourceRoot) return;
    const css = doc.createElement('link');
    css.rel = 'stylesheet';
    css.href = new URL('../../css/result-card.css',import.meta.url).href;
    doc.head.append(css);
    const root = doc.createElement('div');
    if (!race) root.className = 'bridgeResultOverlay';
    doc.body.append(root);
    const card = createResultCard(root);
    let shown, albumOpen;
    const sync = () => {
      const source = doc.querySelector(race ? '#end:not([hidden])' : '#bui .bmodal:has(.bpass)');
      const album = !race && !!doc.querySelector('#bui .bmodal.alb');
      const resume = albumOpen && !album;
      albumOpen = album;
      if (album || !source){
        card.close();
        if (!source) shown = null;
        return;
      }
      if (shown === source && !resume) return;
      const replaced = race ? raceResult(doc,card,source,resultLang) : bridgeResult(card,source,lang,onStar,resume);
      if (replaced){
        source.classList.add('resultCardReplaced');
        shown = source;
      }
    };
    const observer = new doc.defaultView.MutationObserver(sync);
    observer.observe(sourceRoot,race ? {attributes:true,attributeFilter:['hidden']} : {childList:true});
    doc.defaultView.addEventListener('pagehide',() => {
      observer.disconnect();
      card.destroy();
    },{once:true});
    sync();
  });
}
