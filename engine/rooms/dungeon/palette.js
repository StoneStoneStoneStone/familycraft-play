export const LOOK = 'warm';

const looks = {
  warm: {
    wall: '#5E5A55', floor: '#6E6862', ground: '#4A4642',
    fog: '#26231F', background: '#1E1B18', sky: '#E9E4DC', dust: '#BDB3A6', structure: '#B9B2AA'
  },
  cool: {
    wall: '#5A5D62', floor: '#6A6D72', ground: '#46484B',
    fog: '#222428', background: '#1B1D20', sky: '#DDE1E6', dust: '#B4B7BA', structure: '#A9AEB4'
  }
};

export const arenaLight = { sky: '#FFE6C2', ground: '#8B725C', shaft: '#FFE6C2', rune: '#FFC94D' };
export const warmFire = { core: '#FFE9A8', body: '#FFC94D', edge: '#FF9A2E' };
export const fireBowl = '#725440';

export function dungeonPalette(search = ''){
  const query = new URLSearchParams(search);
  const look = query.get('look');
  return looks[query.has('debug') && Object.hasOwn(looks, look) ? look : LOOK];
}
