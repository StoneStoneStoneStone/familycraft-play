// Puppeteer: install before first navigation, including reloads and new room URLs.
// Only affects test pages. fc-config.js honors a pre-existing FC_CONFIG object.
export async function useLocalRelay(page){
  await page.evaluateOnNewDocument(() => {
    window.FC_CONFIG = {};
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    const url = new URL(location.href);
    if (!url.pathname.endsWith('/game.html')) return;
    url.searchParams.set('net', 'wifi');
    history.replaceState(history.state, '', url.href);
  });
}
