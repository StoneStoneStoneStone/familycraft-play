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
  details.className = 'resultCardRaceDetails';
  const summary = doc.createElement('div');
  summary.className = 'raceResultSummary';
  const fox = doc.createElement('div');
  fox.className = 'raceResultFox';
  const portrait = find('#rFace').cloneNode();
  portrait.removeAttribute('id');
  portrait.removeAttribute('style');
  const rank = title.match(/\d+$/)?.[0];
  const quote = doc.createElement('p');
  quote.textContent = rank === '1' ? '“โห เร็วจริงด้วย!”' : '“พรุ่งนี้มาแก้มือใหม่นะ!”';
  fox.append(portrait,quote);

  const stats = doc.createElement('div');
  stats.className = 'raceResultStats';
  const [time,correct,record] = find('#rScore').textContent.split(' · ');
  const breakdown = doc.createElement('dl');
  for (const [label,value] of [['เวลา',time?.slice('เวลา '.length)],['ตอบถูก',correct?.slice('ตอบถูก '.length)],['อันดับ',rank]]){
    if (!value) continue;
    const line = doc.createElement('div');
    const term = doc.createElement('dt');
    const amount = doc.createElement('dd');
    term.textContent = label;
    amount.textContent = value;
    if (label === 'เวลา' && record){
      const note = doc.createElement('span');
      note.className = 'raceResultRecord';
      note.textContent = record;
      amount.append(note);
    }
    line.append(term,amount);
    breakdown.append(line);
  }
  stats.append(breakdown);
  summary.append(fox,stats);

  const leaderboard = find('.hsbox').cloneNode(true);
  leaderboard.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
  leaderboard.hidden = true;
  details.append(summary,leaderboard);

  const loot = new Map([
    ['ไม้','../../img/items/log.png'],
    ['หิน','../../img/kayblocks/stone_top.png'],
    ['เมล็ด','../../img/items/seeds.png'],
    ['กล่องสุ่ม','../../home/img/ic-chest.png']
  ]);
  const rewards = [];
  for (const item of source.querySelectorAll('#rew > div')){
    const label = item.textContent.trim().replace(/\s*[×*]\s*/, ' ×');
    const content = doc.createDocumentFragment();
    const [name] = label.split(' ×');
    const art = loot.get(name);
    if (art){
      const icon = doc.createElement('img');
      icon.src = new URL(art,import.meta.url).href;
      icon.alt = '';
      if (name === 'หิน') icon.className = 'raceResultStone';
      content.append(icon);
    }
    content.append(label);
    rewards.push({content});
  }
  const noReward = find('.norew')?.textContent;
  const back = find('#backBtn');
  const replay = control(find('#again'));
  const canReturn = back && !back.hidden;
  const scores = {label:'ตารางคะแนน',run(event){
    const opening = leaderboard.hidden;
    leaderboard.hidden = !opening;
    summary.hidden = opening;
    event.currentTarget.setAttribute('aria-expanded', String(opening));
  },expanded:false};
  card.show({lang,title,details,reward:rewards.length ? rewards : noReward ? {label:noReward} : null,
    primary:canReturn ? control(back) : replay,
    back:canReturn ? replay : null,
    extra:[scores]});
  return true;
}

export function bridgeResult(card,source,lang,onStar,resume){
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
