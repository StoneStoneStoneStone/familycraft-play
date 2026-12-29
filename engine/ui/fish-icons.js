// The premium fishing pictures (owner pick "A mixed with B", 2026-12-10; design/fishing/premium, copied in by tools/fishing-premium-assets.py):
// one painted 3D-clay icon per animal, odd find and bait (img/fishing/items/<item id>.png, cut to the visible box so long thin fish read as big
// as round ones), used by the shop, the fish book, a friend's catch bubble, the bag and the shop's toasts; and the painted oak / cream UI (img/fishing/).
const BASE = new URL('../../img/fishing/', import.meta.url).href;
/* a painted UI piece by file name ('fishing_coin.png') */
export const fishingImg = name => BASE + name;
/* the item id of a FISH / JUNK row (or an id that already is one) */
export const itemIdOf = f => typeof f === 'string' ? (/^(fish|junk|bait)_/.test(f) ? f : 'fish_' + f) : (f.junk ? 'junk_' : 'fish_') + f.id;
/* the icon of an item id (fish_squid, junk_boot, bait_worm) or a FISH / JUNK row */
export const iconUrl = f => BASE + 'items/' + itemIdOf(f) + '.png';
/* the painted Sun coin as an <img> (decorative: the number next to it carries the meaning) */
export const coinImg = (cls = 'kCoin') => `<img class="${cls}" src="${BASE}fishing_coin.png" alt="" draggable="false">`;
