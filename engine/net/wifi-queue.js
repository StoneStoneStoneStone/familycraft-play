const STATE = new Set(['st', 'mobs', 'boss']);

export function wifiQueue(post, nextTick = fn => setTimeout(fn, 0)){
  const pending = new Map();
  let scheduled = false, sending = false, unloading = false;

  function schedule(){
    if (unloading || scheduled || sending || !pending.size) return;
    scheduled = true;
    nextTick(() => {
      scheduled = false;
      if (unloading) return;
      sending = true;
      const messages = [...pending.values()];
      pending.clear();
      void post(messages, messages.some(m => m.k === 'bye')).catch(() => {}).finally(() => {
        sending = false;
        schedule();
      });
    });
  }

  return {
    send(message){
      if (unloading) return;
      const key = STATE.has(message.k) ? message.k : Symbol();
      pending.delete(key);
      pending.set(key, message);
      schedule();
    },
    unload(bye){
      unloading = true;
      const messages = [...pending.values(), bye];
      pending.clear();
      // Start the keepalive request now, since the page may disappear before an active POST settles.
      return post(messages, true).catch(() => {});
    }
  };
}
