import { TUNING } from '../../data/tuning.js';

export function travel(game, room, role, redirect = false){
  const { net } = game;
  if (net.traveling) return;
  net.traveling = true;
  const fading = !!game.room.audio?.bed;
  game.room.audio?.stop();
  game.music?.setDuck(1);
  game.save();
  // Following a snapshot is a fresh join. Only a crossing puts the family back aboard.
  const gate = (game.room.id === 'home' && room === 'skull') || (game.room.id === 'skull' && room === 'home');
  if (redirect && gate) sessionStorage.removeItem('fc-arrive');
  else sessionStorage.setItem('fc-arrive', game.room.id);
  const url = new URL(location.href);
  for (const param of ['fresh', 'host', 'join', 'from']) url.searchParams.delete(param);
  url.searchParams.set('room', room);
  if (role) url.searchParams.set(role, net.code);
  if (role === 'join') url.searchParams.set('from', game.room.id);
  if (gate && !redirect){
    const wave = document.createElement('div'), H = TUNING.harbour;
    wave.id = 'gateWave'; wave.style.setProperty('--wipeSec', H.wipeSec + 's');
    wave.style.setProperty('--crest', H.crestPx + 'px'); wave.style.setProperty('--foam', H.foamPx + 'px');
    wave.style.zIndex = H.wipeLayer;
    document.body.append(wave);
    setTimeout(() => location.assign(url), H.wipeSec * 1000);
  } else if (fading) setTimeout(() => location.assign(url), TUNING.dungeonFx.ambientFadeSec * 1000);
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
          method: 'POST', body: JSON.stringify({ ...message, f: net.id }), keepalive: true
        });
        if (!response.ok){ net.leavingRoom = false; return; }
      } catch {
        net.leavingRoom = false; return;
      }
    } else net.send(message);
  }
  travel(game, room, net.host ? 'host' : null);
}
