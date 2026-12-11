/**
 * Same-origin API proxy for Cloudflare Pages.
 *
 * The browser calls `/api/*` on the Pages host; this Function forwards the
 * request to the configured API origin. That keeps session cookies first-party
 * and avoids adding CORS to the API.
 *
 * Configure `API_ORIGIN` in Pages → Settings → Environment variables.
 * Do not use a VITE_ prefix: this value must never reach the browser bundle.
 */
export async function onRequest(context) {
  const origin = (context.env.API_ORIGIN || '').trim().replace(/\/$/, '');
  if (!origin) {
    return json(503, 'INTERNAL', 'API_ORIGIN is not configured for this Pages project.');
  }

  const incoming = new URL(context.request.url);
  let target;
  try {
    target = new URL(origin + incoming.pathname + incoming.search);
  } catch {
    return json(503, 'INTERNAL', 'API_ORIGIN is not a valid URL.');
  }
  if (target.protocol !== 'https:' && target.hostname !== 'localhost') {
    return json(503, 'INTERNAL', 'API_ORIGIN must use HTTPS.');
  }

  const headers = new Headers(context.request.headers);
  headers.delete('host');
  headers.delete('cf-ipcountry');
  headers.delete('cf-ray');
  headers.delete('x-real-ip');
  // Preserve the real client IP: the API trusts forwarded headers and keys rate
  // limits and audit rows on it. Cloudflare exposes it as CF-Connecting-IP.
  const clientIp = context.request.headers.get('cf-connecting-ip');
  if (clientIp) headers.set('x-forwarded-for', clientIp);
  headers.delete('cf-connecting-ip');
  headers.set('x-forwarded-proto', 'https');

  const method = context.request.method.toUpperCase();
  const init = {
    method,
    headers,
    redirect: 'manual',
  };
  if (method !== 'GET' && method !== 'HEAD') {
    init.body = context.request.body;
  }

  let response;
  try {
    response = await fetch(target.toString(), init);
  } catch {
    return json(502, 'FIBER_UNAVAILABLE', 'The API could not be reached.');
  }

  const responseHeaders = new Headers(response.headers);
  // Workers fetch returns a decoded body; stale encoding/length headers break clients.
  responseHeaders.delete('content-encoding');
  responseHeaders.delete('content-length');
  responseHeaders.delete('transfer-encoding');

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: responseHeaders,
  });
}

function json(status, code, message) {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}
