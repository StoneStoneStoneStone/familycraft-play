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
  save(){ return copyRows(this.list); }
}
