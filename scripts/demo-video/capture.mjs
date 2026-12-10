import fs from 'node:fs';
import path from 'node:path';
import { attachPage, launchBrowser, newPage } from './browser.mjs';
import { sleep } from './cdp.mjs';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9333;
const APP = 'https://holdly.pages.dev';
const OUT = path.resolve('demo/raw');
const PROFILE = path.resolve('tools/demo-profile');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const manifest = { app: APP, scenes: [], consoleErrors: [], httpErrors: [] };
const email = `demo.video.${Date.now()}@example.test`;
const password = 'DemoVideo2026!';
fs.writeFileSync(path.join(OUT, 'deliverable.txt'), 'Holdly demo deliverable. Encrypted locally, verified by the buyer.\n');

function note(scene) {
  manifest.scenes.push({ scene, at: new Date().toISOString() });
  console.log('scene', scene);
}

async function run() {
  const { browser, edge } = await launchBrowser({
    port: PORT,
    edgePath: EDGE,
    profileDir: PROFILE,
  });

  try {
    browser.on((msg) => {
      if (msg.method === 'Page.javascriptDialogOpening') {
        browser
          .send('Page.handleJavaScriptDialog', { accept: true }, msg.sessionId)
          .catch(() => undefined);
      }
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
        const text = (msg.params.args || [])
          .map((arg) => arg.value ?? arg.description ?? arg.type)
          .join(' ');
        manifest.consoleErrors.push(text);
      }
      if (msg.method === 'Network.responseReceived' && msg.params?.response?.status >= 400) {
        manifest.httpErrors.push({
          status: msg.params.response.status,
          url: msg.params.response.url,
        });
      }
    });

    const creator = await attachPage(browser);
    await creator.enable();

    // 1 — landing
    await creator.goto(APP + '/', 2200);
    await creator.shot(OUT, '01-landing');
    note('01-landing');

    // 2 — fixture gallery
    await creator.goto(APP + '/demo', 1800);
    await creator.shot(OUT, '02-gallery');
    note('02-gallery');

    // 3 — sign up
    await creator.goto(APP + '/signup', 1500);
    await creator.setInput('#signup-name', 'Demo Creator');
    await creator.setInput('#signup-email', email);
    await creator.setInput('#signup-password', password);
    await creator.setInput('#signup-confirm', password);
    await creator.settle(300);
    await creator.shot(OUT, '03-signup');
    note('03-signup');
    await creator.clickText('create account');
    try {
      await creator.waitFor(`location.pathname.includes('/dashboard')`, 20000, 'dashboard');
    } catch (error) {
      const debug = await creator.text();
      fs.writeFileSync(path.join(OUT, 'signup-debug.txt'), debug);
      await creator.shot(OUT, 'signup-debug');
      throw new Error('signup failed: ' + debug.slice(0, 400));
    }
    await creator.settle(1200);
    await creator.shot(OUT, '04-dashboard');
    note('04-dashboard');

    // 4 — create a deal
    await creator.goto(APP + '/deals/new', 1800);
    await creator.settle(800);
    const createText = await creator.text();
    fs.writeFileSync(path.join(OUT, 'create-debug.txt'), createText);
    await creator.waitFor(
      `document.body.innerText.includes('Create API draft') || document.body.innerText.includes('Create local preview')`,
      20000,
      'create button',
    );
    const liveCreate = (await creator.text()).includes('Create API draft');
    if (!liveCreate) throw new Error('create page is not in live session mode');
    await creator.shot(OUT, '05-create-deal');
    note('05-create-deal');
    await creator.clickText('create api draft');
    await creator.waitFor(`document.body.innerText.includes('link ready')`, 25000, 'deal created');
    await creator.settle(800);
    await creator.shot(OUT, '06-created');
    note('06-created');

    let bodyText = await creator.text();
    let link = (bodyText.match(/https:\/\/holdly\.pages\.dev\/d\/[A-Za-z0-9]+#k=[A-Za-z0-9_-]{43}/) || [])[0];
    if (!link) {
      fs.writeFileSync(path.join(OUT, 'link-debug.txt'), bodyText);
      throw new Error('buyer link not found on the success card');
    }
    if (!link) throw new Error('buyer link not found');
    const match = link.match(/\/d\/([A-Za-z0-9]+)#k=([A-Za-z0-9_-]{43})/);
    if (!match) throw new Error('buyer link malformed: ' + link);
    manifest.publicId = match[1];
    manifest.buyerToken = match[2];
    manifest.buyerLink = link;
    fs.writeFileSync(path.join(OUT, 'manifest.partial.json'), JSON.stringify(manifest, null, 2));

    // 5 — open creator detail and prepare the hold
    await creator.clickText('open creator detail');
    await creator.waitFor(`location.pathname.includes('/deals/')`, 15000, 'creator deal page');
    await creator.waitFor(
      `document.body.innerText.includes('Prepare payment hold')`,
      30000,
      'prepare hold button',
    );
    await creator.settle(700);
    await creator.shot(OUT, '07-deal-draft');
    note('07-deal-draft');

    await creator.clickText('prepare payment hold');
    await creator.waitFor(`document.body.innerText.includes('Save this delivery key')`, 30000, 'delivery key');
    await creator.settle(900);
    await creator.shot(OUT, '08-hold-prepared');
    note('08-hold-prepared');

    const holdText = await creator.text();
    const keyMatches = holdText.match(/0x[0-9a-fA-F]{64}/g) || [];
    if (!keyMatches.length) throw new Error('delivery key not found in page');
    manifest.deliveryKey = keyMatches[0];
    fs.writeFileSync(path.join(OUT, 'manifest.partial.json'), JSON.stringify(manifest, null, 2));
    console.log('deal', manifest.publicId, 'key saved');

    fs.writeFileSync(path.join(OUT, 'state.part1.json'), JSON.stringify(manifest, null, 2));

    // 6 — buyer pays the real invoice
    const buyer = await newPage(browser, 'about:blank');
    await buyer.enable();
    await buyer.goto(link, 2600);
    await buyer.goto(
      `${APP}/d/${manifest.publicId}/pay#k=${manifest.buyerToken}`,
      2200,
    );
    await buyer.waitFor(
      `document.body.innerText.includes('Fiber payment hold')`,
      30000,
      'checkout',
    );
    await buyer.shot(OUT, '09-checkout');
    note('09-checkout');

    await buyer.clickText('pay from shared testnet wallet');
    await buyer.waitFor(
      `document.body.innerText.includes('RECEIVED') || document.body.innerText.includes('Awaiting bond')`,
      120000,
      'payment received',
    );
    await buyer.settle(1000);
    await buyer.shot(OUT, '10-paid');
    note('10-paid');

    // 7 — creator funds the bond
    await creator.goto(`${APP}/deals/${manifest.publicId}`, 2200);
    await creator.waitFor(
      `document.body.innerText.includes('Awaiting bond')`,
      60000,
      'awaiting bond',
    );
    await creator.clickText('fund bond from shared testnet wallet');
    await creator.waitFor(
      `document.body.innerText.includes('Funds locked') || document.body.innerText.includes('FUNDS_LOCKED')`,
      120000,
      'funds locked',
    );
    await creator.settle(1000);
    await creator.shot(OUT, '11-bond-funded');
    note('11-bond-funded');

    // 8 — encrypted delivery
    const dealUrl = `${APP}/deals/${manifest.publicId}`;
    try {
      await creator.waitFor(
        `Boolean(document.querySelector('#delivery-file'))`,
        25000,
        'delivery form',
      );
    } catch {
      await creator.goto(dealUrl, 2400);
      await creator.waitFor(
        `Boolean(document.querySelector('#delivery-file'))`,
        30000,
        'delivery form after reload',
      );
    }
    await creator.setFileInput('#delivery-file', path.join(OUT, 'deliverable.txt'));
    await creator.setInput('#delivery-key', manifest.deliveryKey);
    await creator.settle(400);
    await creator.shot(OUT, '12-delivery-form');
    await creator.clickText('submit encrypted delivery');
    try {
      await creator.waitFor(
        `document.body.innerText.includes('Delivered')`,
        30000,
        'delivered',
      );
    } catch {
      await creator.goto(dealUrl, 2400);
      await creator.waitFor(
        `document.body.innerText.includes('Delivered')`,
        30000,
        'delivered after reload',
      );
    }
    await creator.settle(1000);
    await creator.shot(OUT, '13-delivered');
    note('13-delivered');

    // 9 — buyer approves, then verifies the download
    await buyer.goto(
      `${APP}/d/${manifest.publicId}/status#k=${manifest.buyerToken}`,
      2400,
    );
    await buyer.waitFor(
      `document.body.innerText.includes('DELIVERED')`,
      60000,
      'delivered status',
    );
    await buyer.shot(OUT, '14-buyer-delivered');
    await buyer.clickText('approve & release');
    await buyer.waitFor(
      `document.body.innerText.includes('RELEASED')`,
      90000,
      'released',
    );
    await buyer.settle(1000);
    await buyer.shot(OUT, '15-released');
    note('15-released');

    await buyer.clickText('download decrypted file');
    await buyer.waitFor(
      `document.body.innerText.includes('Verified and downloaded')`,
      45000,
      'download verified',
    );
    await buyer.settle(700);
    await buyer.shot(OUT, '16-download');
    note('16-download');

    // 10 — receipt
    await creator.goto(`${APP}/deals/${manifest.publicId}/receipt`, 2200);
    await creator.waitFor(
      `document.body.innerText.toLowerCase().includes('escrow receipt')`,
      30000,
      'receipt',
    );
    await creator.settle(700);
    await creator.shot(OUT, '17-receipt');
    note('17-receipt');

    fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
    console.log('capture complete for', manifest.publicId);
  } finally {
    edge.kill();
  }
}

run().catch(async (error) => {
  console.error(error);
  fs.writeFileSync(
    path.join(OUT, 'error.json'),
    JSON.stringify({ error: String(error), manifest }, null, 2),
  );
  process.exitCode = 1;
});
