// Permanent room pouches. Each fall has its own uid, even at the same spot.
import { splitBag } from './downed.js';

const copyRows = rows => rows.map(row => ({ ...row, items: row.items.map(s => ({ ...s })) }));

export class Pouches {
  constructor(items, rows = []){ this.items = items; this.list = copyRows(rows); }
  put(uid, owner, { x, y, z }, inv){
    if (this.list.some(row => row.uid === uid)) return null;
    const { slots, items } = splitBag(inv.save(), this.items);
    if (!items.length) return null;
    const row = { uid, owner, x, y, z, items };
    this.list.push(row); inv.slots = slots; inv.bus.emit('inv', {});
    return row;
  }
  take(uid, owner, inv){
    const i = this.list.findIndex(row => row.uid === uid && row.owner === owner);
    if (i < 0) return 0;
    const row = this.list[i]; let count = 0;
    for (const s of row.items){ const n = inv.add(s.id, s.n, true); s.n -= n; count += n; }
    if (count){
      row.items = row.items.filter(s => s.n > 0);
      if (!row.items.length) this.list.splice(i, 1);
      inv.bus.emit('inv', {});
    }
    return count;
  }
  applyChange({ k, uid, owner, x, y, z, items }){
    if (!uid || typeof uid !== 'string' || !Array.isArray(items) ||
        items.some(s => !this.items[s?.id] || !Number.isSafeInteger(s.n) || s.n <= 0)) return false;
    const i = this.list.findIndex(r => r.uid === uid);
    if (k === 'pouchPut'){
      if (i >= 0 || !items.length || typeof owner !== 'string' || ![x,y,z].every(Number.isFinite)) return false;
      this.list.push({ uid, owner, x, y, z, items:items.map(s => ({...s})) });
    } else if (k === 'pouchTake' && i >= 0){
      if (items.length) this.list[i].items = items.map(s => ({...s}));
      else this.list.splice(i,1);
    } else return false;
    return true;
  }
  save(){ return copyRows(this.list); }
}
