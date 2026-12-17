let serial = 0;
// clay 3D star art (design/npc-coder/clay-icons.png); resolved from this file so host pages in other folders load it too
const clayStar = state => new URL(`../../img/ui/clay/star-${state}.webp`,import.meta.url).href;
const starTitles = {
  th: ['ผ่านแล้ว!', 'เก่งมาก!', 'สุดยอด!'],
  en: ['Cleared!', 'Great!', 'Perfect!']
};

export function resultCardTitle(title, lang, stars){
  const earned = stars.filter(star => star.earned).length;
  return (lang === 'en' ? starTitles.en : starTitles.th)[earned - 1] ?? title;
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
        jewel.innerHTML = `<img class="resultCardStarOff" src="${clayStar('off')}" alt="" draggable="false"><img class="resultCardStarOn" src="${clayStar('on')}" alt="" draggable="false">`;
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
