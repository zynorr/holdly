import fs from 'node:fs';
import path from 'node:path';
import { attachPage, launchBrowser, newPage } from './browser.mjs';
import { sleep } from './cdp.mjs';
import { createRecorder, installCursor, moveCursorTo, typeSlowly } from './screencast.mjs';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9336;
const APP = 'https://holdly.pages.dev';
const OUT = path.resolve('demo/live');
const CLIPS = path.join(OUT, 'clips');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(CLIPS, { recursive: true });

const email = `live.demo.${Date.now()}@example.test`;
const password = 'DemoVideo2026!';
const objective = { publicId: null, buyerToken: null, deliveryKey: null, email };

async function clickWithCursor(page, label) {
  const needle = label.toLowerCase();
  const found = await page.eval(`(() => {
    const nodes = [...document.querySelectorAll('button, a, [role="button"], input[type="submit"]')];
    const el = nodes.find((node) => (node.innerText || node.value || '').toLowerCase().includes(${JSON.stringify(needle)}) && !node.disabled);
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const rect = el.getBoundingClientRect();
    if (window.__holdlyCursor) window.__holdlyCursor(rect.x + rect.width / 2, rect.y + rect.height / 2);
    return true;
  })()`);
  if (!found) throw new Error('button not found: ' + label);
  await sleep(420);
  await page.clickText(label);
}

async function goto(page, url, ms = 1600) {
  await page.goto(url, ms);
  await installCursor(page);
}

async function scroll(page, y, steps = 8, delay = 90) {
  for (let i = 1; i <= steps; i += 1) {
    await page.eval(`window.scrollTo(0, ${Math.round((y * i) / steps)})`);
    await sleep(delay);
  }
}

async function run() {
  const { browser, edge } = await launchBrowser({
    port: PORT,
    edgePath: EDGE,
    profileDir: path.resolve('tools/demo-profile-live'),
  });
  const record = createRecorder(browser);

  try {
    browser.on((msg) => {
      if (msg.method === 'Page.javascriptDialogOpening') {
        browser
          .send('Page.handleJavaScriptDialog', { accept: true }, msg.sessionId)
          .catch(() => undefined);
      }
    });

    const creator = await attachPage(browser);
    await creator.enable();

    // 01 — landing and gallery
    let rec = await record(creator, path.join(CLIPS, '01-intro'), '01-intro');
    await goto(creator, APP + '/', 2200);
    await sleep(2200);
    await scroll(creator, 620, 10, 110);
    await sleep(1200);
    await goto(creator, APP + '/demo', 1800);
    await sleep(1200);
    await scroll(creator, 480, 8, 90);
    await sleep(1400);
    await rec.stop();

    // 02 — sign up with real typing
    rec = await record(creator, path.join(CLIPS, '02-signup'), '02-signup');
    await goto(creator, APP + '/signup', 1600);
    await typeSlowly(creator, '#signup-name', 'Demo Creator');
    await typeSlowly(creator, '#signup-email', email, 22);
    await typeSlowly(creator, '#signup-password', password, 24);
    await typeSlowly(creator, '#signup-confirm', password, 24);
    await clickWithCursor(creator, 'create account');
    await creator.waitFor(`location.pathname.includes('/dashboard')`, 25000, 'dashboard');
    await installCursor(creator);
    await sleep(1800);
    await rec.stop();

    // 03 — create a deal and prepare the hold
    rec = await record(creator, path.join(CLIPS, '03-create-hold'), '03-create-hold');
    await goto(creator, APP + '/deals/new', 1800);
    await creator.waitFor(
      `document.body.innerText.includes('Create API draft')`,
      25000,
      'create button',
    );
    await clickWithCursor(creator, 'create api draft');
    await creator.waitFor(`document.body.innerText.includes('link ready')`, 25000, 'created');
    await installCursor(creator);
    await sleep(1800);
    await scroll(creator, 260, 5, 90);
    await clickWithCursor(creator, 'open creator detail');
    await creator.waitFor(`location.pathname.includes('/deals/')`, 15000, 'deal page');
    await installCursor(creator);
    await creator.waitFor(`document.body.innerText.includes('Prepare payment hold')`, 30000, 'hold button');
    await sleep(1400);
    await clickWithCursor(creator, 'prepare payment hold');
    await creator.waitFor(`document.body.innerText.includes('Save this delivery key')`, 30000, 'key panel');
    await installCursor(creator);
    await sleep(1600);
    await scroll(creator, 340, 6, 80);
    await sleep(1200);

    // issue the buyer capability while recording
    await clickWithCursor(creator, 'issue / rotate buyer link');
    await creator.waitFor(`document.body.innerText.includes('#k=')`, 20000, 'buyer link');
    await installCursor(creator);
    await sleep(1400);
    const pageText = await creator.text();
    const link = (pageText.match(/https:\/\/holdly\.pages\.dev\/d\/[A-Za-z0-9]+#k=[A-Za-z0-9_-]{43}/) || [])[0];
    if (!link) throw new Error('buyer link missing after issue');
    const parts = link.match(/\/d\/([A-Za-z0-9]+)#k=([A-Za-z0-9_-]{43})/);
    if (!parts) throw new Error('buyer link malformed');
    objective.publicId = parts[1];
    objective.buyerToken = parts[2];
    const keyFromPanel = await creator.eval(`(() => {
      const code = [...document.querySelectorAll('code')].find((node) => /^0x[0-9a-f]{64}$/i.test((node.textContent || '').trim()));
      return code ? code.textContent.trim() : null;
    })()`);
    objective.deliveryKey = keyFromPanel;
    fs.writeFileSync(path.join(OUT, 'objective.json'), JSON.stringify(objective, null, 2));
    await rec.stop();

    // 04 — buyer pays
    const buyer = await newPage(browser, 'about:blank');
    await buyer.enable();
    rec = await record(buyer, path.join(CLIPS, '04-pay'), '04-pay');
    await goto(buyer, link, 2400);
    await goto(buyer, `${APP}/d/${objective.publicId}/pay#k=${objective.buyerToken}`, 2200);
    await buyer.waitFor(`document.body.innerText.includes('Fiber payment hold')`, 30000, 'checkout');
    await sleep(1400);
    await clickWithCursor(buyer, 'pay from shared testnet wallet');
    await buyer.waitFor(
      `document.body.innerText.includes('RECEIVED') || document.body.innerText.includes('Awaiting bond')`,
      120000,
      'payment received',
    );
    await installCursor(buyer);
    await sleep(1800);
    await rec.stop();

    if (!objective.deliveryKey) throw new Error('delivery key was not captured');
    fs.writeFileSync(path.join(OUT, 'deliverable.txt'), 'Holdly live demo deliverable.\n');

    // 05 — bond and encrypted delivery
    rec = await record(creator, path.join(CLIPS, '05-bond-deliver'), '05-bond-deliver');
    await goto(creator, `${APP}/deals/${objective.publicId}`, 2400);
    await creator.waitFor(`document.body.innerText.includes('Awaiting bond')`, 60000, 'awaiting bond');
    await sleep(1200);
    await clickWithCursor(creator, 'fund bond from shared testnet wallet');
    await creator.waitFor(
      `document.body.innerText.includes('Funds locked') || document.body.innerText.includes('FUNDS_LOCKED')`,
      120000,
      'funds locked',
    );
    await installCursor(creator);
    await sleep(1600);
    try {
      await creator.waitFor(`Boolean(document.querySelector('#delivery-file'))`, 25000, 'delivery form');
    } catch {
      await goto(creator, `${APP}/deals/${objective.publicId}`, 2400);
      await creator.waitFor(`Boolean(document.querySelector('#delivery-file'))`, 30000, 'delivery form');
    }
    await creator.setFileInput('#delivery-file', path.join(OUT, 'deliverable.txt'));
    await moveCursorTo(creator, '#delivery-file');
    await sleep(700);
    await typeSlowly(creator, '#delivery-key', objective.deliveryKey, 8);
    await sleep(600);
    await clickWithCursor(creator, 'submit encrypted delivery');
    try {
      await creator.waitFor(`document.body.innerText.includes('Delivered')`, 30000, 'delivered');
    } catch {
      const body = await creator.text();
      fs.writeFileSync(path.join(OUT, 'delivery-debug.txt'), body);
      await goto(creator, `${APP}/deals/${objective.publicId}`, 2400);
      await creator.waitFor(`document.body.innerText.includes('Delivered')`, 30000, 'delivered after reload');
    }
    await installCursor(creator);
    await sleep(1800);
    await rec.stop();

    // 06 — approve and verify the download
    rec = await record(buyer, path.join(CLIPS, '06-approve'), '06-approve');
    await goto(buyer, `${APP}/d/${objective.publicId}/status#k=${objective.buyerToken}`, 2400);
    await buyer.waitFor(`document.body.innerText.includes('DELIVERED')`, 60000, 'delivered');
    await sleep(1200);
    await clickWithCursor(buyer, 'approve & release');
    await buyer.waitFor(`document.body.innerText.includes('RELEASED')`, 90000, 'released');
    await installCursor(buyer);
    await sleep(1400);
    await clickWithCursor(buyer, 'download decrypted file');
    await buyer.waitFor(`document.body.innerText.includes('Verified and downloaded')`, 60000, 'verified');
    await sleep(1800);
    await rec.stop();

    // 07 — receipt
    rec = await record(creator, path.join(CLIPS, '07-receipt'), '07-receipt');
    await goto(creator, `${APP}/deals/${objective.publicId}/receipt`, 2400);
    await creator.waitFor(
      `document.body.innerText.toLowerCase().includes('escrow receipt')`,
      30000,
      'receipt',
    );
    await installCursor(creator);
    await sleep(2200);
    await scroll(creator, 420, 8, 80);
    await sleep(1600);
    await rec.stop();
  } finally {
    edge.kill();
  }

  fs.writeFileSync(path.join(OUT, 'objective.json'), JSON.stringify(objective, null, 2));
  console.log('clips 01-03 done');
}

run().catch((error) => {
  console.error(error);
  fs.writeFileSync(path.join(OUT, 'error.json'), JSON.stringify({ error: String(error), objective }, null, 2));
  process.exitCode = 1;
});
