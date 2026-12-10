import fs from 'node:fs';
import path from 'node:path';
import { attachPage, launchBrowser } from './browser.mjs';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const OUT = path.resolve('demo/raw');
const PORT = 9334;

const endcard = `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{margin:0;height:100%;background:#14100E;color:#F7F1E8;font-family:'Segoe UI',Arial,sans-serif}
  .wrap{height:100%;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:26px;text-align:center}
  h1{font-size:96px;margin:0;letter-spacing:-2px}
  p{margin:0;font-size:30px;color:#D8CEC2}
  .links{display:flex;gap:34px;font-size:26px;color:#FFC83D;font-family:Consolas,monospace}
  .note{font-size:22px;color:#8A7F76}
</style></head><body><div class="wrap">
  <h1>Holdly</h1>
  <p>Escrow links for cross-border creative work. Held until delivered.</p>
  <div class="links"><span>holdly.pages.dev</span><span>github.com/zynorr/holdly</span></div>
  <p class="note">CKB testnet only — no real money.</p>
</div></body></html>`;

function terminalHtml(tests, ready, worker) {
  const lines = [
    ...tests.map((line) => ({ text: line, tone: 'ok' })),
    ...ready.map((line) => ({ text: line, tone: 'json' })),
    ...worker.map((line) => ({ text: line, tone: 'log' })),
  ];
  const rows = lines
    .map(
      (line, index) =>
        `<div class="line" data-i="${index}" style="opacity:0">${line.text
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')}</div>`,
    )
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;height:100%;background:#0B0F0C;font-family:Consolas,'Cascadia Mono',monospace}
    .term{box-sizing:border-box;width:100%;height:100%;padding:26px 34px;color:#D7E4D9;font-size:21px;line-height:1.45}
    .bar{display:flex;gap:8px;margin-bottom:18px}
    .dot{width:12px;height:12px;border-radius:50%;background:#3A3F3A}
    .dot.g{background:#3FB950}.dot.y{background:#D29922}.dot.r{background:#F85149}
    .line{white-space:pre-wrap}
    .line[data-tone="ok"]{color:#7EE787}
  </style></head><body><div class="term">
    <div class="bar"><span class="dot r"></span><span class="dot y"></span><span class="dot g"></span></div>
    <div id="lines">${rows}</div>
  </div>
  <script>
    window.__setLines = (n) => {
      for (const el of document.querySelectorAll('.line')) {
        el.style.opacity = Number(el.dataset.i) < n ? '1' : '0';
      }
    };
  </script></body></html>`;
}

async function run() {
  const { browser, edge } = await launchBrowser({
    port: PORT,
    edgePath: EDGE,
    profileDir: path.resolve('tools/demo-profile-cards'),
  });
  try {
    const page = await attachPage(browser);
    await page.enable();

    const shot = async (name) => {
      const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(data, 'base64'));
    };

    await page.goto('data:text/html;charset=utf-8,' + encodeURIComponent(endcard), 900);
    await shot('endcard');

    const tests = fs.existsSync(path.join(OUT, 'terminal-tests.txt'))
      ? fs.readFileSync(path.join(OUT, 'terminal-tests.txt'), 'utf8').split(/\r?\n/).filter(Boolean)
      : ['$ npm test'];
    const ready = fs.existsSync(path.join(OUT, 'terminal-ready.txt'))
      ? fs.readFileSync(path.join(OUT, 'terminal-ready.txt'), 'utf8').split(/\r?\n/).filter(Boolean)
      : ['{"status":"ready"}'];
    const worker = fs.existsSync(path.join(OUT, 'terminal-worker.txt'))
      ? fs.readFileSync(path.join(OUT, 'terminal-worker.txt'), 'utf8').split(/\r?\n/).filter(Boolean)
      : ['worker running'];

    const html = terminalHtml(tests.slice(0, 10), ready.slice(0, 10), worker.slice(0, 8));
    await page.goto('data:text/html;charset=utf-8,' + encodeURIComponent(html), 900);
    const total = Math.min(28, tests.length + ready.length + worker.length);
    for (let n = 1; n <= total; n += 1) {
      await page.eval(`window.__setLines(${n})`);
      await new Promise((resolve) => setTimeout(resolve, 170));
      await shot('term-' + String(n).padStart(3, '0'));
    }
    console.log('cards rendered, terminal frames', total);
  } finally {
    edge.kill();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
