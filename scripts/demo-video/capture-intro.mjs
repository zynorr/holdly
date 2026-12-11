import path from 'node:path';
import { attachPage, launchBrowser } from './browser.mjs';
import { sleep } from './cdp.mjs';
import { createRecorder, installCursor } from './screencast.mjs';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9337;
const APP = 'https://holdly.pages.dev';
const CLIPS = path.resolve('demo/live/clips');

async function scroll(page, y, steps, delay) {
  for (let i = 1; i <= steps; i += 1) {
    await page.eval(`window.scrollTo(0, ${Math.round((y * i) / steps)})`);
    await sleep(delay);
  }
}

async function run() {
  const { browser, edge } = await launchBrowser({
    port: PORT,
    edgePath: EDGE,
    profileDir: path.resolve('tools/demo-profile-intro'),
  });
  const record = createRecorder(browser);
  try {
    const page = await attachPage(browser);
    await page.enable();
    const rec = await record(page, path.join(CLIPS, '00-intro-long'), '00-intro-long');

    await page.goto(APP + '/', 2200);
    await installCursor(page);
    await sleep(4000);
    await scroll(page, 520, 10, 350);
    await sleep(2500);

    await page.goto(APP + '/demo', 2000);
    await installCursor(page);
    await sleep(3000);
    await scroll(page, 420, 8, 320);
    await sleep(2000);
    await scroll(page, 820, 8, 320);
    await sleep(2500);

    await rec.stop();
    console.log('long intro recorded');
  } finally {
    edge.kill();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
