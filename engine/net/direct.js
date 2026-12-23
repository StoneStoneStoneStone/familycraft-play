// One direct device-to-device link (WebRTC data channel) for engine/net/saver.js. Ordered and reliable, like the carrier it relieves.
// The room's own channel carries one offer and one answer (all addresses are gathered first, so it costs two messages, not dozens).
// No TURN relay: on networks that block direct links it simply never opens, and the game stays on the paid carrier.
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }], GATHER_MS = 1500, MAX_WAITING = 65536;

export const canRtc = () => typeof RTCPeerConnection === 'function';

export function rtcLink({ offer, signal, onOpen, onData, onClose }){
  const pc = new RTCPeerConnection({ iceServers: ICE }); let ch = null, over = false;
  const end = tell => { if (over) return; over = true; try { ch?.close(); } catch (e) {} try { pc.close(); } catch (e) {} if (tell) onClose(); };
  const use = c => { ch = c; c.onopen = () => { if (!over) onOpen(); }; c.onmessage = e => { if (!over && typeof e.data === 'string') onData(e.data); }; c.onclose = () => end(true); };
  const gathered = () => new Promise(ok => { if (pc.iceGatheringState === 'complete') return ok(); setTimeout(ok, GATHER_MS); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') ok(); }); });
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') end(true); };
  (async () => {
    if (offer){ pc.ondatachannel = e => use(e.channel); await pc.setRemoteDescription({ type: 'offer', sdp: offer }); await pc.setLocalDescription(await pc.createAnswer()); }
    else { use(pc.createDataChannel('fc')); await pc.setLocalDescription(await pc.createOffer()); }
    await gathered(); if (!over) signal(offer ? 'answer' : 'offer', pc.localDescription.sdp);
  })().catch(() => end(true));
  return {
    ready: () => !over && ch?.readyState === 'open' && ch.bufferedAmount < MAX_WAITING,
    send(text){ try { ch.send(text); return true; } catch (e) { return false; } },
    answer(sdp){ if (!over && !offer && pc.signalingState === 'have-local-offer') pc.setRemoteDescription({ type: 'answer', sdp }).catch(() => end(true)); },
    fail: () => end(true), close: () => end(false)
  };
}
