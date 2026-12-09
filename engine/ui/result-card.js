let serial = 0;
const starTitles = {
  th: ['ผ่านแล้ว!', 'เก่งมาก!', 'สุดยอด!'],
  en: ['Cleared!', 'Great!', 'Perfect!']
};

export function resultCardTitle(title, lang, stars){
  const earned = stars.filter(star => star.earned).length;
  return (lang === 'en' ? starTitles.en : starTitles.th)[earned - 1] ?? title;
}

const star = 'M60 8Q65 7 69 15L81 37L106 42Q119 44 111 55L93 75L97 101Q99 114 87 109L60 97L34 109Q21 115 23 101L27 75L9 55Q1 44 14 42L39 37L51 15Q55 8 60 8Z';

function glossyStar(){
  const id = 'result-star-' + ++serial;
  return `<svg viewBox="0 0 120 126" aria-hidden="true">
    <defs>
      <linearGradient id="${id}-body" x2=".25" y2="1">
        <stop stop-color="var(--star-light)"/><stop offset=".55" stop-color="var(--star-body)"/><stop offset="1" stop-color="var(--star-base)"/>
      </linearGradient>
      <linearGradient id="${id}-rim" x2=".45" y2="1">
        <stop stop-color="#fffde8"/><stop offset=".53" stop-color="var(--star-rim)"/><stop offset="1" stop-color="var(--star-base)"/>
      </linearGradient>
      <linearGradient id="${id}-shine" x2="1" y2=".6">
        <stop stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
      </linearGradient>
      <clipPath id="${id}-face"><path d="${star}"/></clipPath>
    </defs>
    <path d="${star}" transform="translate(0 8)" fill="var(--star-depth)" stroke="var(--star-edge)" stroke-width="3"/>
    <path d="${star}" fill="url(#${id}-rim)" stroke="var(--star-base)" stroke-width="2"/>
    <path d="${star}" transform="translate(60 59) scale(.87) translate(-60 -59)" fill="url(#${id}-body)" stroke="var(--star-light)" stroke-width="2"/>
    <g clip-path="url(#${id}-face)">
      <path d="M6 94L89 11l13 14L24 107zM28 112l79-80 5 7-79 79z" fill="#fff" opacity=".24"/>
      <path class="resultCardSweep" d="M0 0h35l-65 118h-35z" fill="url(#${id}-shine)"/>
    </g>
    <path d="M53 21q6-10 10-7M16 48l21-5" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="3.5" stroke-linecap="round"/>
  </svg>`;
}

export function createResultCard(root){
  const doc = root.ownerDocument;
  const node = (tag, name, content) => {
    const element = doc.createElement(tag);
    element.className = name;
    if (content) element.textContent = content;
    return element;
  };
  const dialog = node('dialog', 'resultCard');
  const titleId = 'result-title-' + ++serial;
  dialog.setAttribute('aria-labelledby',titleId);
  dialog.addEventListener('cancel', event => event.preventDefault());
  root.append(dialog);
  let timers = [];
  function close(){
    timers.forEach(clearTimeout);
    timers = [];
    if (dialog.open) dialog.close();
  }
  function action({label,run,icon,expanded},name){
    const control = node('button',name,label);
    control.type = 'button';
    if (expanded !== undefined) control.setAttribute('aria-expanded',String(expanded));
    if (icon){
      control.innerHTML = icon;
      control.title = label;
      control.setAttribute('aria-label',label);
    }
    control.onclick = run;
    return control;
  }
  function show({title,lang,stars = [],reward,details,primary,back,extra = [],animate = true,onStar}){
    close();
    dialog.lang = lang;
    dialog.classList.toggle('resultCardNoStars',!stars.length);
    const frame = node('div','resultCardFrame');
    const header = node('header','resultCardHeader');
    const heading = node('h2','resultCardTitle',resultCardTitle(title,lang,stars));
    heading.id = titleId;
    heading.tabIndex = -1;
    heading.autofocus = true;
    header.append(heading);
    frame.append(header);
    if (stars.length){
      const rays = node('div','resultCardRays');
      rays.setAttribute('aria-hidden','true');
      rays.innerHTML = '<i></i><i></i><i></i><i></i><i></i>';
      const row = node('div','resultCardStars');
      const motion = animate && !doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches;
      let delay = 140;
      stars.forEach(({label,earned}, index) => {
        const item = node('div','resultCardAward');
        const jewel = node('span','resultCardJewel');
        jewel.innerHTML = glossyStar();
        item.setAttribute('role','img');
        item.setAttribute('aria-label',label + (earned ? ' ✓' : ' –'));
        item.append(jewel,node('span','resultCardCaption',label));
        if (earned && animate){
          timers.push(setTimeout(() => {
            item.classList.add('earned');
            item.classList.toggle('resultCardPop',motion);
            onStar?.(index);
          },delay));
          if (motion) delay += 210;
          else item.classList.add('earned');
        } else if (earned) item.classList.add('earned');
        row.append(item);
      });
      frame.append(rays,row);
    }
    if (details) frame.append(details);
    if (reward){
      const rewards = node('div','resultCardRewards');
      for (const {icon,label,content} of [reward].flat()){
        const chip = node('div','resultCardReward');
        if (icon){
          const emblem = node('span','resultCardRewardIcon');
          emblem.setAttribute('aria-hidden','true');
          emblem.innerHTML = icon;
          chip.append(emblem);
        }
        chip.append(content ?? label);
        rewards.append(chip);
      }
      frame.append(rewards);
    }
    frame.append(action(primary,'resultCardPrimary'));
    if (back || extra.length){
      const footer = node('div','resultCardFooter');
      if (back) footer.append(action(back,'resultCardBack'));
      extra.forEach(option => footer.append(action(option,'resultCardExtra')));
      frame.append(footer);
    }
    dialog.replaceChildren(frame);
    dialog.showModal();
  }
  return {show,close,destroy(){ close(); dialog.remove(); }};
}
