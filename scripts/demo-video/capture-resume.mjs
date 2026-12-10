import fs from 'node:fs';
import path from 'node:path';
import { attachPage, launchBrowser, newPage } from './browser.mjs';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9335;
const APP = 'https://holdly.pages.dev';
const OUT = path.resolve('demo/raw');
const STATE = JSON.parse(fs.readFileSync(path.join(OUT, 'manifest.partial.json'), 'utf8'));
const email = process.argv[2];
const password = process.argv[3] || 'DemoVideo2026!';
if (!email) throw new Error('usage: node capture-resume.mjs <creator-email> [password]');

const { publicId, buyerToken } = STATE;
if (!publicId || !buyerToken) throw new Error('manifest.partial.json is missing ids');

async function run() {
  const { browser, edge } = await launchBrowser({
    port: PORT,
    edgePath: EDGE,
    profileDir: path.resolve('tools/demo-profile-resume'),
  });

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

    // creator signs back in
    await creator.goto(APP + '/login', 1600);
    await creator.setInput('#login-email', email);
    await creator.setInput('#login-password', password);
    await creator.eval(`(() => {
      const button = document.querySelector('form button[type="submit"]');
      if (!button) throw new Error('login submit not found');
      button.click();
      return true;
    })()`);
    try {
      await creator.waitFor(`location.pathname.includes('/dashboard')`, 25000, 'dashboard');
    } catch {
      const debug = await creator.text();
      fs.writeFileSync(path.join(OUT, 'login-debug.txt'), debug);
      throw new Error('login failed: ' + debug.slice(0, 300));
    }

    // delivered state from the creator side
    await creator.goto(`${APP}/deals/${publicId}`, 2400);
    await creator.waitFor(
      `document.body.innerText.includes('Delivered')`,
      45000,
      'delivered creator view',
    );
    await creator.settle(900);
    await creator.shot(OUT, '13-delivered');

    // buyer approves
    const buyer = await newPage(browser, 'about:blank');
    await buyer.enable();
    await buyer.goto(`${APP}/d/${publicId}#k=${buyerToken}`, 2400);
    await buyer.goto(`${APP}/d/${publicId}/status#k=${buyerToken}`, 2400);
    await buyer.waitFor(
      `document.body.innerText.includes('DELIVERED')`,
      45000,
      'delivered buyer view',
    );
    await buyer.settle(800);
    await buyer.shot(OUT, '14-buyer-delivered');

    await buyer.clickText('approve & release');
    await buyer.waitFor(
      `document.body.innerText.includes('RELEASED')`,
      90000,
      'released',
    );
    await buyer.settle(900);
    await buyer.shot(OUT, '15-released');

    await buyer.clickText('download decrypted file');
    await buyer.waitFor(
      `document.body.innerText.includes('Verified and downloaded')`,
      60000,
      'verified download',
    );
    await buyer.settle(800);
    await buyer.shot(OUT, '16-download');

    // receipt after release
    await creator.goto(`${APP}/deals/${publicId}/receipt`, 2400);
    await creator.waitFor(
      `document.body.innerText.toLowerCase().includes('escrow receipt')`,
      30000,
      'receipt',
    );
    await creator.settle(700);
    await creator.shot(OUT, '17-receipt');

    fs.writeFileSync(
      path.join(OUT, 'manifest.resume.json'),
      JSON.stringify(
        {
          publicId,
          buyerToken,
          deliveryKey: STATE.deliveryKey,
          scenes: ['13-delivered', '14-buyer-delivered', '15-released', '16-download', '17-receipt'],
        },
        null,
        2,
      ),
    );
    console.log('resume capture complete', publicId);
  } finally {
    edge.kill();
  }
}

run().catch((error) => {
  console.error(error);
  fs.writeFileSync(path.join(OUT, 'error-resume.json'), JSON.stringify({ error: String(error) }, null, 2));
  process.exitCode = 1;
});
