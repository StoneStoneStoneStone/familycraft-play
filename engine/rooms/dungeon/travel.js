export function travel(game, room, role){
  const { net } = game;
  if (net.traveling) return;
  net.traveling = true;
  game.save();
  if (room === 'home' && game.room.id === 'dungeon'){
    sessionStorage.setItem('dungeon-return', '1');
  }
  const url = new URL(location.href);
  for (const param of ['fresh', 'host', 'join', 'from']) url.searchParams.delete(param);
  url.searchParams.set('room', room);
  if (role) url.searchParams.set(role, net.code);
  if (room === 'home' && role === 'join') url.searchParams.set('from', 'dungeon');
  location.assign(url);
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
