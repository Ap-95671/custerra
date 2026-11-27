import { createHmac, timingSafeEqual } from 'node:crypto';

export class CusterraError extends Error {
  constructor(status, retryAfter) {
    super(`Custerra request failed (HTTP ${status})`);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

export class CusterraClient {
  #api;
  #key;
  #fetch;

  constructor({ origin, key, environment = 'live', fetcher = fetch }) {
    const url = new URL(origin);
    if (url.username || url.password || url.pathname !== '/' || url.search || url.hash
      || !(url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname))))
      throw new TypeError('Supply an HTTPS origin or a local loopback origin');
    const pattern = environment === 'sandbox' ? /^cst_sbx_[A-Za-z0-9_-]{43}$/ : /^cst_[A-Za-z0-9_-]{43}$/;
    if (!['sandbox','live'].includes(environment) || !pattern.test(key)) throw new TypeError('Key and environment do not match');
    this.#api = url.origin + '/api/v1/' + (environment === 'sandbox' ? 'sandbox' : 'b2b');
    this.#key = key;
    this.#fetch = fetcher;
  }
  nearby(query) { return this.#request('/hazards/nearby?' + new URLSearchParams(query)); }
  location(query) { return this.#request('/risk/location?' + new URLSearchParams(query)); }
  route(payload) { return this.#request('/risk/route',payload); }

  async #request(path,payload) {
    const headers = { authorization: 'Bearer ' + this.#key, accept: 'application/json' };
    if (payload !== undefined) headers['content-type'] = 'application/json';
    const response = await this.#fetch(this.#api + path,{
      method: payload === undefined ? 'GET' : 'POST', headers, redirect:'manual',
      body: payload === undefined ? undefined : JSON.stringify(payload), signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new CusterraError(response.status,response.headers.get('retry-after'));
    }
    const decoder = new TextDecoder();
    let text = '', bytes = 0;
    for await (const chunk of response.body) {
      bytes += chunk.byteLength;
      if (bytes > 1_048_576) throw new RangeError('Response exceeded the client limit');
      text += decoder.decode(chunk,{stream:true});
    }
    return JSON.parse(text+decoder.decode());
  }
}

/**
 * Check exact body bytes and atomically register the delivery ID.
 * remember(id) must accept an ID only once for this receiver, for at least seven days.
 */
export async function verifyWebhook({ secret, headers, body, remember, now = Math.floor(Date.now()/1000) }) {
  if (!(body instanceof Uint8Array) || body.byteLength > 4096 || !/^[A-Za-z0-9_-]{43}$/.test(secret)) return false;
  const normalized = new Headers(headers);
  const timestamp=normalized.get('custerra-timestamp'), id=normalized.get('custerra-delivery');
  const version=normalized.get('custerra-key-version'), signature=normalized.get('custerra-signature');
  if (!/^\d{10}$/.test(timestamp ?? '') || !Number.isSafeInteger(now) || Math.abs(Number(timestamp)-now)>300
    || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id ?? '')
    || !/^[1-9]\d{0,9}$/.test(version ?? '') || !/^v1=[0-9a-f]{64}$/.test(signature ?? '')) return false;
  const expected=createHmac('sha256',Buffer.from(secret,'base64url')).update(`v1.${timestamp}.${id}.${version}.`).update(body).digest();
  return timingSafeEqual(expected,Buffer.from(signature.slice(3),'hex')) && await remember(id) === true;
}
