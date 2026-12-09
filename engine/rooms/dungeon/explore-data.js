import { contains, DOORS, doorFootprint, footprint, ROOMS, SPAWN } from './layout.js';

const clue = slot => ({ clue: { door: 'chest', slot } });

export const EXPLORE = {
  id: 'bonebud',
  interactables: [
    { id: 'mouth-banner', kind: 'banner', room: 'mouth', at: [22, 11], mark: [22.2, 1.55, 11.42],
      name: { th: 'ธงปากถ้ำ', en: 'Cave banner' },
      text: { th: 'แตะที่มีประกายเพื่อสำรวจ', en: 'Tap a sparkle to explore.' } },
    { id: 'm1-crest', kind: 'carving', room: 'm1', at: [23, 23], mark: [23.65, 1.65, 23.24],
      name: { th: 'ตราข้างโล่', en: 'Shield crest' },
      text: { th: 'โบนบัดฝากตราแรกไว้ตรงนี้', en: 'Bone Bud left the first mark here.' },
      requires: 'roomClear', gives: clue(1) },
    { id: 'm2-note', kind: 'note', room: 'm2', at: [4, 27], mark: [4, 1.21, 27],
      name: { th: 'โน้ตบนลัง', en: 'Crate note' },
      text: { th: 'เจอใบที่สองแล้ว!', en: 'You found the second scrap!' },
      requires: 'roomClear', gives: clue(2) },
    { id: 'lever-note', kind: 'note', room: 'lever', at: [16, 30], mark: [16.45, .93, 30.15],
      name: { th: 'ป้ายบนโต๊ะเทียน', en: 'Candle table note' },
      text: { th: 'ใบสุดท้ายอยู่บนโต๊ะ', en: 'The last scrap is on the table.' }, gives: clue(3) },
    { id: 'chest-banner', kind: 'banner', room: 'chest', at: [28, 22], mark: [28.8, 1.57, 22.42],
      name: { th: 'ธงห้องลับ', en: 'Treasure banner' },
      text: { th: 'ที่นี่คือมุมเก็บสมบัติของโบนบัด', en: 'This is Bone Bud’s treasure nook.' } }
  ],
  secretDoors: [
    { id: 'chest', room: 'm1', layoutDoor: 'chest', accessAt: [24, 18],
      name: { th: 'ประตูรหัส', en: 'Code door' }, reward: 'secretChest',
      clues: ['m1-crest', 'm2-note', 'lever-note'],
      puzzle: { type: 'clueCode', bands: { a: 0, b: 1, c: 0 }, defaultBand: 'a' } }
  ]
};

export function validateExplore(data){
  const { interactables, secretDoors } = data, entries = [...interactables, ...secretDoors];
  const walk = footprint();
  const reachable = new Set();
  function trace(blocked){
    reachable.clear();
    const queue = [SPAWN];
    for (const [x, z] of queue){
      const cell = [x, z].join();
      if (!walk(x, z) || blocked.has(cell) || reachable.has(cell)) continue;
      reachable.add(cell);
      queue.push([x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]);
    }
  }
  if (new Set(entries.map(e => e.id)).size !== entries.length) throw new Error('Duplicate explore ID');
  const inRoom = (id, at) => ROOMS.some(room => room.id === id && contains(room, ...at));
  trace(new Set());
  for (const spot of interactables){
    if (!inRoom(spot.room, spot.at) || !reachable.has(spot.at.join())) throw new Error('Invalid explore spot ' + spot.id);
    const clue = spot.gives?.clue;
    if (clue && !secretDoors.some(door => door.id === clue.door && door.clues[clue.slot - 1] === spot.id))
      throw new Error('Invalid clue reference ' + spot.id);
  }
  for (const door of secretDoors){
    const layout = DOORS.find(d => d.id === door.layoutDoor && d.joins.includes(door.room));
    if (!layout) throw new Error('Invalid explore door ' + door.id);
    trace(new Set(doorFootprint(layout).map(cell => cell.join())));
    if (!inRoom(door.room, door.accessAt) || !reachable.has(door.accessAt.join()) ||
        !Array.from(door.clues).every((id, i) => interactables.some(s => s.id === id &&
          s.gives?.clue.door === door.id && s.gives.clue.slot === i + 1 && reachable.has(s.at.join()))))
      throw new Error('Invalid clue order or door access ' + door.id);
  }
  return true;
}

validateExplore(EXPLORE);
