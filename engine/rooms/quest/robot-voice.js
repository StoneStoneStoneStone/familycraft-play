// Recorded Thai lines for the code room (owner 2026-12-18: every robot line voiced, free route): Robobit = macOS Kanya + robot filter,
// TurBot = Microsoft Niwat (edge-tts), each opening on its A beep. A clip is music/voice/robots/code/<key>.mp3, key = FNV-1a of
// "<robot>|<Thai text>", so a line whose text changes simply falls back to the beeps until it is re-rendered.
const KEYS = new Set(['0148b2aa','03da500e','06a9c325','1be5c322','1f3e941c','22e3693e','42e066e9','5cdb3f82','5eeda3c3','666d7504','8560eee9','8f0b26c4','9a712a39','9baa2f07','a85a012f','add367d8','b2f0361b','c1e5a948','cd2d00a5','d2d12caf','e0721e0b','e444fa4a','ee1920b3','fc67ff9d']);
export function lineKey(robot, th){ let h = 0x811c9dc5; for (let i = 0; i < th.length + robot.length + 1; i++){ const c = (robot + '|' + th).charCodeAt(i); h = Math.imul(h ^ c, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); }
export function lineClip(robot, th){ const k = th ? lineKey(robot, th) : ''; return KEYS.has(k) ? 'music/voice/robots/code/' + k + '.mp3' : null; }
