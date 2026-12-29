// A loopback port can belong to a different FamilyCraft worktree.
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';

export async function checkoutURL(address){
  const url = new URL(address);
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) return address;
  const file = 'engine/game.js';
  const response = await fetch(new URL(file, url));
  if (response.ok && await response.text() === await readFile(new URL('../' + file, import.meta.url), 'utf8'))
    return address;

  const { server } = await import('../serve.mjs');
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  server.unref();
  const local = new URL(url.pathname + url.search + url.hash, 'http://127.0.0.1:' + server.address().port);
  console.warn(url.origin, 'does not match this checkout. Running tests at', local.href);
  return local.href;
}
