export const boneBudIcon = key => key ? 'img/quiz/' + key + '.webp' : '';

const paths = {
  speaker: '<path fill="currentColor" stroke="none" d="M6 24h11l16-13v42L17 40H6Z"/><path d="M41 23a13 13 0 0 1 0 18m6-25a23 23 0 0 1 0 32"/>',
  arrow: '<path d="M12 32h38M34 17l16 15-16 15"/>',
  right: '<path d="m10 33 15 15 29-32"/>',
  wrong: '<path d="M15 15l34 34M49 15 15 49"/>'
};
export const glyph = key => `<svg aria-hidden="true" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">${paths[key]}</svg>`;
