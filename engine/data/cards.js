// Device-local card ownership, shared across rooms.
const KEY = 'fc-cards';
let trackCard;

export function setCardTracker(track){
  trackCard = track;
}

export const cards = {
  list(){
    try {
      const ids = JSON.parse(localStorage.getItem(KEY));
      return Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : [];
    } catch {
      return [];
    }
  },
  has(id){ return cards.list().includes(id); },
  own(id){
    const ids = cards.list();
    if (ids.includes(id)) return;
    localStorage.setItem(KEY, JSON.stringify([...ids, id]));
    trackCard?.('card_get', { id });
  },
};
