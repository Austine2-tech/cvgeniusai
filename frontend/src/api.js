import { authClient, API } from './neon.js';

async function send(path, { method, json, pdf } = {}) {
  const { data } = await authClient.getSession();
  let res;
  try {
    res = await fetch(`${API}/api${path}`, {
      method: method || (json || pdf ? 'POST' : 'GET'),
      headers: { Authorization: `Bearer ${data?.session?.token}`,
        ...(json && { 'Content-Type': 'application/json' }), ...(pdf && { 'Content-Type': 'application/pdf' }) },
      body: json ? JSON.stringify(json) : pdf,
    });
  } catch {
    throw new Error(`Cannot reach the server at ${API}. Check your connection and that the API is running.`);
  }
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Request failed.');
  return res;
}

export const api = async (path, options) => (await send(path, options)).json();
export const apiFile = async (path, options) => new Uint8Array(await (await send(path, options)).arrayBuffer());

export function saveFile(bytes, name, type = 'application/pdf') {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
