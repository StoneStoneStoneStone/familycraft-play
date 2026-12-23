// 0002 preview only. Adapt the browser broadcast API to serve.mjs on the same LAN.
// No SDK, credentials or external database. Keep the game and netSaver unchanged.
(() => {
  const url = new URL(location.href);
  url.searchParams.delete('net');
  url.searchParams.set('debug', '1');
  history.replaceState(history.state, '', url);
  window.FC_CONFIG = { supabaseUrl: location.origin, supabaseAnonKey: 'local-preview-only' };
  window.supabase = {
    createClient() {
      return {
        removeChannel: channel => channel.close(),
        channel(name) {
          if (!/^familycraft-[A-Z]{4}$/.test(name)) throw Error('Invalid preview room');
          const endpoint = '/fc/room/' + name.slice(-4);
          let stream, receive, tail = Promise.resolve();
          return {
            on(type, options, fn) { receive = fn; return this; },
            subscribe(status) {
              stream = new EventSource(endpoint + '?id=' + window.__g.net.id);
              stream.onmessage = e => receive({ payload: JSON.parse(e.data) });
              stream.onopen = () => status('SUBSCRIBED');
              stream.onerror = () => status('CHANNEL_ERROR');
            },
            send({payload}) {
              const body = JSON.stringify(payload);
              const post = () => fetch(endpoint, {method:'POST', body, keepalive:payload.k === 'bye'});
              if (payload.k === 'bye') return post().catch(() => {});
              return tail = tail.then(post).catch(() => {});
            },
            close() { stream?.close(); }
          };
        }
      };
    }
  };
  const tag = document.createElement('div');
  tag.style.cssText = 'position:fixed;bottom:env(safe-area-inset-bottom,0px);left:50%;transform:translateX(-50%);z-index:2147483647;background:#12304bee;color:white;padding:3px 9px;border-radius:8px;font:12px sans-serif;white-space:nowrap;pointer-events:none';
  document.body.append(tag);
  setInterval(() => {
    const net = window.__g?.net, s = net?.tx?.saver;
    tag.textContent = '0002 • ' + (!s ? (net?.on ? 'ไม่ได้ใช้ 0002' : 'ทดสอบใน Wi-Fi') :
      !s.peers.size ? 'รอเพื่อน' : s.direct ? 'ต่อตรง WebRTC' : 'ผ่านคอมพิวเตอร์');
  }, 500);
})();
