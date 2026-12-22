export class HttpError extends Error {
  constructor(message, status, url) { super(message); this.status = status; this.url = url; }
}

export async function getJson(url, { headers = {}, timeoutMs = 20000 } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'skyblock-dashboard/0.1 (personal progression planner)', Accept: 'application/json', ...headers },
      signal: ctrl.signal,
    });
    const text = await res.text();
    let body;
    try { body = JSON.parse(text); } catch { body = { raw: text.slice(0, 300) }; }
    if (!res.ok) {
      const err = new HttpError(body?.cause || body?.errorMessage || body?.detail || `HTTP ${res.status}`, res.status, url);
      err.code = body?.code || null; err.body = body;
      throw err;
    }
    return body;
  } catch (e) {
    if (e.name === 'AbortError') throw new HttpError(`Timeout after ${timeoutMs}ms`, 0, url);
    throw e;
  } finally { clearTimeout(t); }
}
