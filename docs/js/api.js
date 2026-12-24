import { SERVER } from './config.js';
// gives up after a few seconds, so a slow server never keeps anyone out of the room
export async function api(path, body) {
  const res = await fetch(`${SERVER}/api/${path}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error('Algo ha fallado');
  return res.json();
}
