export const SCHOOL_YEARS = ['R', 'Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'Y7'];
export const isSchoolYear = year => SCHOOL_YEARS.includes(year);

export function playYear(game){
  const local = game.profileYear ?? game.profile?.year;
  const years = [local, ...Array.from(game.net?.remotes?.values() ?? [], peer => peer.s?.year)];
  const ranks = years.filter(isSchoolYear).map(year => SCHOOL_YEARS.indexOf(year));
  return SCHOOL_YEARS[Math.min(SCHOOL_YEARS.length - 1, ...ranks)];
}

export function yearBand(year){
  const rank = SCHOOL_YEARS.indexOf(year);
  return rank < 2 ? '4-6' : rank < 5 ? '7-9' : '10-12';
}
