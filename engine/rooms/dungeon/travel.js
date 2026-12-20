import { TUNING } from '../../data/tuning.js';

export function travel(game, room, role){
  const { net } = game;
  if (net.traveling) return;
  net.traveling = true;
  const fading = !!game.room.audio?.bed;
  game.room.audio?.stop();
  game.music?.setDuck(1);
  game.save();
  sessionStorage.setItem('fc-arrive', game.room.id);   /* the next room places the player by where they came from (skull: forecourt from the dungeon; home: the jetty from the skull island) */
  const url = new URL(location.href);
  for (const param of ['fresh', 'host', 'join', 'from']) url.searchParams.delete(param);
  url.searchParams.set('room', room);
  if (role) url.searchParams.set(role, net.code);
  if (role === 'join') url.searchParams.set('from', game.room.id);
  if (fading) setTimeout(() => location.assign(url), TUNING.dungeonFx.ambientFadeSec * 1000);
  else location.assign(url);
}

export async function leadTravel(game, room){
  const { net } = game;
  if (net.traveling || net.leavingRoom) return;
  net.leavingRoom = true;
  if (net.host){
    const message = { k: 'go', room };
    if (net.via === 'wifi'){
      // Wait for the relay to broadcast before unloading the host page.
      try {
        const response = await fetch('fc/room/' + net.code, {
          method: 'POST', body: JSON.stringify({ ...message, f: net.id }), keepalive: true, headers: { 'x-fc-tok': net.tx?.tok || '' }
        });
        if (!response.ok) return;
      } catch {
        return;
      } finally {
        net.leavingRoom = false;
      }
    } else net.send(message);
  }
  travel(game, room, net.host ? 'host' : null);
}
