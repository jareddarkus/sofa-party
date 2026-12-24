import { SERVER } from './config.js';
export async function api(path, body) {
  const token = localStorage.token;
  let res;
  try {
    res = await fetch(`${SERVER}/api/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { ...(body && { 'content-type': 'application/json' }), ...(token && { authorization: `Bearer ${token}` }) },
      body: body && JSON.stringify(body),
    });
  } catch { throw new Error('No hay conexión'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { if (res.status === 401 && path !== 'login') delete localStorage.token; throw new Error(data.error || 'Algo ha fallado'); }
  return data;
}
