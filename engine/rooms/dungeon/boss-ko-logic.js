export function recoveryTarget(room, choice){
  if (choice === 'spawn'){
    const [x, z] = room.spawn;
    return { x, z };
  }
  if (choice !== 'retry') return null;
  const { x, z, open } = room.doors.bigDoor;
  // A friend may still be fighting. The adjacent cell is the arena entrance.
  return { x, z: open ? z : z + 1 };
}

export function rescueStep(state, dt, friend, rescued, action){
  if (state.remaining > 0 && rescued) return null;
  const remaining = friend ? Math.max(0, state.remaining - dt) : 0;
  return { remaining, compact: remaining > 0 && (action === 'wait' || (state.compact && action !== 'open')) };
}
