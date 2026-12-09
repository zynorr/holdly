/**
 * Headless responsiveness sweep for the Holdly UI preview.
 *
 * Usage:
 *   node scripts/ui-sweep.mjs [baseUrl]
 *
 * Defaults to http://localhost:3003. Launches headless Chrome with the DevTools
 * protocol, emulates 375px, 768px, and 1440px viewports, visits every route, and checks:
 *   - horizontal document overflow (scrollWidth vs clientWidth)
 *   - uncaught exceptions / console errors
 *   - failed or 4xx/5xx requests
 *   - Anton display font availability
 *   - hero image decode (landing page)
 *
 * Screenshots for key routes are written to the temp folder below.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BASE = (process.argv[2] || process.env.SWEEP_BASE || 'http://localhost:3003').replace(/\/$/, '');
const OUT_DIR = path.join(os.tmpdir(), 'opencode', 'ui-sweep');
const PROFILE_DIR = path.join(OUT_DIR, 'chrome-profile');
const DEBUG_PORT = 9333;
const VIEWPORTS = [
  { name: 'mobile', width: 375, height: 900, mobile: true },
  { name: 'tablet', width: 768, height: 1024, mobile: false },
  { name: 'desktop', width: 1440, height: 1000, mobile: false },
];
const ROUTES = [
  { path: '/', name: 'Landing', shot: true },
  { path: '/login', name: 'Login' },
  { path: '/dashboard', name: 'Dashboard', shot: true },
  { path: '/deals/new', name: 'Create deal', shot: true },
  { path: '/deals/deal-northstar', name: 'Creator deal detail' },
  { path: '/deals/deal-sable/receipt', name: 'Receipt' },
  { path: '/deals/deal-northstar/cashout', name: 'Cash-out', shot: true },
  { path: '/d/tok-fjord-await', name: 'Public deal', shot: true },
  { path: '/d/tok-fjord-await/pay', name: 'Mock checkout' },
  // Vault QA: the four bond/key states in both perspectives.
  { path: '/deals/deal-ember', name: 'Creator awaiting bond', shot: true },
  { path: '/d/tok-ember-bond/status', name: 'Client awaiting bond', shot: true },
  { path: '/deals/deal-kite', name: 'Creator delivered', shot: true },
  { path: '/d/tok-kite-delivered/status', name: 'Client delivered', shot: true },
  { path: '/deals/deal-sable', name: 'Creator released', shot: true },
  { path: '/d/tok-sable-released/status', name: 'Client released', shot: true },
  { path: '/deals/deal-greenline', name: 'Creator refunded', shot: true },
  { path: '/d/tok-greenline-refunded/status', name: 'Client refunded', shot: true },
  { path: '/admin', name: 'Admin' },
  { path: '/demo', name: 'Demo gallery', shot: true },
  { path: '/missing-route', name: '404' },
];

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].filter(Boolean);
const chromePath = CHROME_CANDIDATES.find((candidate) => fs.existsSync(candidate));
if (!chromePath) {
  console.error('No Chrome/Edge executable found. Set CHROME_PATH.');
  process.exit(1);
}

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const chrome = spawn(
  chromePath,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--hide-crash-restore-bubble',
    `--remote-debugging-port=${DEBUG_PORT}`,
    `--user-data-dir=${PROFILE_DIR}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
);

async function waitForDevtools() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
      if (response.ok) return response.json();
    } catch {
      // Chrome is still starting.
    }
    await sleep(200);
  }
  throw new Error('Timed out waiting for the Chrome DevTools endpoint.');
}

let nextId = 0;
const pending = new Map();
const eventHandlers = new Set();

function send(method, params = {}, sessionId) {
  return new Promise((resolve, reject) => {
    const id = (nextId += 1);
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params, sessionId }));
  });
}

function waitForEvent(method, sessionId, timeoutMs = 30_000) {
  return new Promise((resolve, reject) => {
    const handler = (message) => {
      if (message.method === method && message.sessionId === sessionId) {
        cleanup();
        resolve(message.params);
      }
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`Timed out waiting for ${method}`));
    }, timeoutMs);
    const cleanup = () => {
      clearTimeout(timer);
      eventHandlers.delete(handler);
    };
    eventHandlers.add(handler);
  });
}

const version = await waitForDevtools();
const socket = new WebSocket(version.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});
socket.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id) {
    const entry = pending.get(message.id);
    if (!entry) return;
    pending.delete(message.id);
    if (message.error) entry.reject(new Error(message.error.message));
    else entry.resolve(message.result);
    return;
  }
  for (const handler of eventHandlers) handler(message);
});

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
await send('Page.enable', {}, sessionId);
await send('Runtime.enable', {}, sessionId);
await send('Log.enable', {}, sessionId);
await send('Network.enable', {}, sessionId);

let consoleErrors = [];
let requestFailures = [];
const networkStatus = new Map();

const onEvent = (message) => {
  if (message.sessionId !== sessionId) return;
  if (message.method === 'Runtime.exceptionThrown') {
    const details = message.params.exceptionDetails;
    consoleErrors.push(
      `Uncaught: ${details.exception?.description || details.text} (${details.url || 'inline'}:${details.lineNumber ?? '?'})`,
    );
  }
  if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
    const text = message.params.args
      .map((arg) => arg.value ?? arg.description ?? arg.type)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    consoleErrors.push(`console.error: ${text.slice(0, 300)}`);
  }
  if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
    consoleErrors.push(`log: ${message.params.entry.text.slice(0, 300)}`);
  }
  if (message.method === 'Network.responseReceived') {
    networkStatus.set(message.params.requestId, {
      url: message.params.response.url,
      status: message.params.response.status,
      type: message.params.type,
    });
  }
  if (message.method === 'Network.loadingFailed') {
    const info = networkStatus.get(message.params.requestId);
    requestFailures.push(
      `${info?.type || 'request'} ${info?.url || message.params.requestId}: ${message.params.errorText}`,
    );
  }
};
eventHandlers.add(onEvent);

function evaluate(expression) {
  return send(
    'Runtime.evaluate',
    { expression, returnByValue: true, awaitPromise: true, userGesture: true },
    sessionId,
  ).then((result) => {
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    }
    return result.result.value;
  });
}

const probe = `(async () => {
  await document.fonts.ready;
  const de = document.documentElement;
  const vw = de.clientWidth;
  const overflow = de.scrollWidth > vw + 1;
  const offenders = [];
  if (overflow) {
    for (const el of document.querySelectorAll('body *')) {
      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      if (rect.right <= vw + 1 && rect.left >= -1) continue;
      let clipped = false;
      let parent = el.parentElement;
      while (parent) {
        const style = getComputedStyle(parent);
        if (/(hidden|clip)/.test(style.overflowX) || /(hidden|clip)/.test(style.overflow)) {
          clipped = true;
          break;
        }
        parent = parent.parentElement;
      }
      if (clipped) continue;
      const className = typeof el.className === 'string' ? el.className : '';
      offenders.push({
        tag: el.tagName.toLowerCase(),
        cls: className.slice(0, 120),
        text: (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 80),
        left: Math.round(rect.left),
        right: Math.round(rect.right),
      });
      if (offenders.length >= 6) break;
    }
  }
  const hero = document.querySelector('img[alt*="architectural studio"]');
  return {
    title: document.title,
    path: location.pathname + location.search,
    vw,
    scrollWidth: de.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    overflow,
    offenders,
    h1: document.querySelector('h1')?.innerText?.trim() ?? null,
    h2: document.querySelector('h2')?.innerText?.trim() ?? null,
    antonLoaded: document.fonts.check('16px Anton'),
    heroImage: hero ? { complete: hero.complete, naturalWidth: hero.naturalWidth } : null,
    bodyTextLength: document.body.innerText.length,
  };
})()`;

const results = [];
for (const viewport of VIEWPORTS) {
  await send(
    'Emulation.setDeviceMetricsOverride',
    {
      width: viewport.width,
      height: viewport.height,
      deviceScaleFactor: 1,
      mobile: viewport.mobile,
    },
    sessionId,
  );

  for (const route of ROUTES) {
    consoleErrors = [];
    requestFailures = [];
    networkStatus.clear();
    const url = `${BASE}${route.path}`;
    const loaded = waitForEvent('Page.loadEventFired', sessionId);
    await send('Page.navigate', { url }, sessionId);
    try {
      await loaded;
    } catch {
      // Continue: the probe may still work and reveal what failed.
    }
    await sleep(1800);
    let data;
    try {
      data = await evaluate(probe);
    } catch (error) {
      data = { error: String(error), path: route.path };
    }

    const badResponses = [...networkStatus.values()]
      .filter((entry) => entry.status >= 400 && !entry.url.includes('favicon'))
      .map((entry) => `${entry.status} ${entry.url}`);

    const result = {
      viewport: viewport.name,
      width: viewport.width,
      route: route.path,
      name: route.name,
      ...data,
      consoleErrors: [...new Set(consoleErrors)],
      requestFailures: [...new Set(requestFailures)],
      badResponses: [...new Set(badResponses)],
    };
    results.push(result);

    if (route.shot) {
      const metrics = await send('Page.getLayoutMetrics', {}, sessionId);
      const content = metrics.cssContentSize;
      const shot = await send(
        'Page.captureScreenshot',
        {
          format: 'png',
          captureBeyondViewport: true,
          clip: {
            x: 0,
            y: 0,
            width: Math.max(viewport.width, Math.ceil(content.width)),
            height: Math.min(14000, Math.ceil(content.height)),
            scale: 1,
          },
        },
        sessionId,
      );
      const fileName = `${viewport.name}-${route.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
      fs.writeFileSync(path.join(OUT_DIR, fileName), Buffer.from(shot.data, 'base64'));
    }
  }
}

await send('Target.closeTarget', { targetId });
socket.close();
chrome.kill();
await sleep(300);

const failures = results.filter(
  (result) =>
    result.overflow ||
    result.error ||
    (result.consoleErrors?.length ?? 0) > 0 ||
    (result.requestFailures?.length ?? 0) > 0 ||
    (result.badResponses?.length ?? 0) > 0 ||
    result.antonLoaded === false ||
    (result.heroImage && result.heroImage.naturalWidth === 0),
);

console.log(`\nHoldly UI sweep against ${BASE}`);
console.log(`Screenshots: ${OUT_DIR}\n`);
for (const result of results) {
  const flags = [];
  if (result.overflow) flags.push(`OVERFLOW ${result.scrollWidth}px > ${result.vw}px`);
  if (result.error) flags.push(`ERROR ${result.error}`);
  if (result.consoleErrors?.length) flags.push(`${result.consoleErrors.length} console error(s)`);
  if (result.requestFailures?.length) flags.push(`${result.requestFailures.length} failed request(s)`);
  if (result.badResponses?.length) flags.push(`${result.badResponses.length} bad response(s)`);
  if (result.antonLoaded === false) flags.push('Anton font missing');
  if (result.heroImage && result.heroImage.naturalWidth === 0) flags.push('hero image broken');
  const status = flags.length ? 'FAIL' : 'OK';
  console.log(
    `${status.padEnd(4)} ${String(result.width).padEnd(4)} ${result.name.padEnd(20)} ${result.path}${flags.length ? ` :: ${flags.join(' | ')}` : ''}`,
  );
  for (const offender of result.offenders ?? []) {
    console.log(`       offender <${offender.tag}> ${offender.left}..${offender.right}px ${offender.text}`);
  }
  for (const message of result.consoleErrors ?? []) console.log(`       ${message}`);
  for (const message of result.requestFailures ?? []) console.log(`       ${message}`);
  for (const message of result.badResponses ?? []) console.log(`       ${message}`);
}
console.log(`\n${results.length - failures.length}/${results.length} checks passed.`);
process.exit(failures.length ? 1 : 0);
