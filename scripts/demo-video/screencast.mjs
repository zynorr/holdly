import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const FFMPEG = path.resolve('tools/ffmpeg/ffmpeg-9.1-essentials_build/bin/ffmpeg.exe');

export function installCursor(page) {
  return page
    .eval(`(() => {
      if (document.getElementById('holdly-cursor')) return true;
      const style = document.createElement('style');
      style.textContent = \`
        #holdly-cursor{position:fixed;z-index:2147483647;width:16px;height:16px;border-radius:50%;
        background:rgba(179,63,22,.95);box-shadow:0 0 0 5px rgba(179,63,22,.22);pointer-events:none;
        transition:left .22s ease,top .22s ease;left:50%;top:50%;transform:translate(-50%,-50%)}
      \`;
      const dot = document.createElement('div');
      dot.id = 'holdly-cursor';
      document.head.append(style);
      document.body.append(dot);
      window.__holdlyCursor = (x, y) => {
        dot.style.left = x + 'px';
        dot.style.top = y + 'px';
      };
      return true;
    })()`)
    .catch(() => false);
}

export async function moveCursorTo(page, selector) {
  const point = await page.eval(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const rect = el.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  })()`);
  if (!point) return false;
  await page.eval(`window.__holdlyCursor && window.__holdlyCursor(${point.x}, ${point.y})`);
  await new Promise((resolve) => setTimeout(resolve, 320));
  return true;
}

export async function typeSlowly(page, selector, value, delayMs = 35) {
  await page.eval(`document.querySelector(${JSON.stringify(selector)}).focus()`);
  for (let index = 1; index <= value.length; index += 1) {
    await page.setInput(selector, value.slice(0, index));
    await moveCursorTo(page, selector);
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  await new Promise((resolve) => setTimeout(resolve, 220));
}

/**
 * Records the page with Page.startScreencast and turns the frames into a clip
 * that preserves the real pacing of the interaction.
 */
export function createRecorder(browser) {
  return async function record(page, dir, name) {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });

    const frames = [];
    let index = 0;
    const handler = (msg) => {
      if (msg.method !== 'Page.screencastFrame') return;
      if (msg.sessionId && page.sessionId && msg.sessionId !== page.sessionId) return;
      const frame = msg.params;
      const file = path.join(dir, `f-${String(++index).padStart(5, '0')}.jpg`);
      fs.writeFileSync(file, Buffer.from(frame.data, 'base64'));
      frames.push({ file, timestamp: frame.metadata.timestamp });
      browser
        .send('Page.screencastFrameAck', { sessionId: frame.sessionId }, page.sessionId)
        .catch(() => undefined);
    };
    browser.on(handler);

    await page.send('Page.bringToFront').catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 350));
    await page.send('Page.startScreencast', {
      format: 'jpeg',
      quality: 82,
      maxWidth: 1920,
      maxHeight: 1080,
      everyNthFrame: 1,
    });

    return {
      async stop() {
        await page.send('Page.stopScreencast').catch(() => undefined);
        browser.handlers = browser.handlers.filter((item) => item !== handler);
        if (frames.length < 2) throw new Error('screencast produced too few frames: ' + name);
        const lines = [];
        for (let i = 0; i < frames.length; i += 1) {
          const current = frames[i];
          const next = frames[i + 1];
          const raw = next ? next.timestamp - current.timestamp : 0.2;
          const duration = Math.min(1.2, Math.max(0.05, raw));
          lines.push(`file '${current.file.replace(/\\/g, '/')}'`);
          lines.push(`duration ${duration.toFixed(3)}`);
        }
        const last = frames[frames.length - 1];
        lines.push(`file '${last.file.replace(/\\/g, '/')}'`);
        lines.push('duration 0.4');
        const list = path.join(dir, 'frames.txt');
        fs.writeFileSync(list, lines.join('\n'));

        const output = path.join(dir, name + '.mp4');
        execFileSync(
          FFMPEG,
          [
            '-hide_banner',
            '-loglevel',
            'error',
            '-y',
            '-f',
            'concat',
            '-safe',
            '0',
            '-i',
            list,
            '-vf',
            'fps=30,scale=1920:1080,format=yuv420p',
            '-c:v',
            'libx264',
            '-preset',
            'veryfast',
            '-crf',
            '20',
            output,
          ],
          { stdio: 'inherit' },
        );
        return output;
      },
    };
  };
}
