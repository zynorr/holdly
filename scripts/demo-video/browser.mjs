import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { CDP, sleep, waitForEndpoint } from './cdp.mjs';

export async function launchBrowser({ port, edgePath, profileDir }) {
  fs.rmSync(profileDir, { recursive: true, force: true });
  const edge = spawn(
    edgePath,
    [
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profileDir}`,
      '--headless=new',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--window-size=1920,1080',
      '--force-device-scale-factor=1',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );

  const version = await waitForEndpoint(`http://127.0.0.1:${port}/json/version`);
  const browser = await CDP.connect(version.webSocketDebuggerUrl);
  return { browser, edge, wsUrl: version.webSocketDebuggerUrl };
}

export async function attachPage(browser) {
  const { targetInfos } = await browser.send('Target.getTargets');
  const page = targetInfos.find((target) => target.type === 'page');
  const { sessionId } = await browser.send('Target.attachToTarget', {
    targetId: page.targetId,
    flatten: true,
  });
  return makePage(browser, sessionId);
}

export async function newPage(browser, url = 'about:blank') {
  const { targetId } = await browser.send('Target.createTarget', { url });
  const { sessionId } = await browser.send('Target.attachToTarget', {
    targetId,
    flatten: true,
  });
  return makePage(browser, sessionId);
}

function makePage(browser, sessionId) {
  const send = (method, params) => browser.send(method, params, sessionId);

  const page = {
    sessionId,
    send,
    async enable() {
      await Promise.all([
        send('Page.enable'),
        send('Runtime.enable'),
        send('Log.enable'),
        send('Network.enable'),
        send('DOM.enable'),
        send('Emulation.setDeviceMetricsOverride', {
          width: 1920,
          height: 1080,
          deviceScaleFactor: 1,
          mobile: false,
        }),
      ]);
    },
    async eval(expression) {
      const result = await send('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      if (result.exceptionDetails) {
        throw new Error(
          'eval failed: ' +
            (result.exceptionDetails.exception?.description || result.exceptionDetails.text),
        );
      }
      return result.result.value;
    },
    async settle(ms = 900) {
      await sleep(ms);
      await this.eval('window.scrollTo(0, 0); document.readyState');
      await sleep(250);
    },
    async goto(url, ms = 1800) {
      await send('Page.navigate', { url });
      await sleep(ms);
      await this.settle(350);
    },
    async text() {
      return this.eval('document.body ? document.body.innerText : ""');
    },
    async exists(expression) {
      try {
        return Boolean(await this.eval(expression));
      } catch {
        return false;
      }
    },
    async waitFor(expression, timeoutMs = 30000, label = 'condition') {
      const start = Date.now();
      while (Date.now() - start < timeoutMs) {
        if (await this.exists(expression)) return true;
        await sleep(400);
      }
      throw new Error('timed out waiting for ' + label);
    },
    async clickText(label) {
      const target = await this.eval(`(() => {
        const needle = ${JSON.stringify(label)}.toLowerCase();
        const nodes = [...document.querySelectorAll('button, a, [role="button"], input[type="submit"]')];
        const el = nodes.find((node) => {
          const text = (node.innerText || node.value || '').toLowerCase();
          return text.includes(needle) && !node.disabled;
        });
        if (!el) return null;
        el.scrollIntoView({ block: 'center' });
        el.click();
        return (el.innerText || el.value || '').trim();
      })()`);
      if (!target) throw new Error('button not found: ' + label);
      await sleep(450);
      return target;
    },
    async shot(dir, name) {
      const capture = async (params) => {
        const result = await Promise.race([
          send('Page.captureScreenshot', params),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('screenshot timeout')), 20000),
          ),
        ]);
        return result.data;
      };
      let data;
      try {
        data = await capture({ format: 'png', fromSurface: true });
      } catch {
        await send('Page.bringToFront').catch(() => undefined);
        data = await capture({ format: 'png', fromSurface: false });
      }
      const file = path.join(dir, name + '.png');
      fs.writeFileSync(file, Buffer.from(data, 'base64'));
      return file;
    },
    async setInput(selector, value, kind = 'input') {
      const proto = kind === 'textarea' ? 'HTMLTextAreaElement' : 'HTMLInputElement';
      await this.eval(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) throw new Error('missing ${selector}');
        const setter = Object.getOwnPropertyDescriptor(window.${proto}.prototype, 'value').set;
        setter.call(el, ${JSON.stringify(value)});
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return el.value;
      })()`);
    },
    async setFileInput(selector, filePath) {
      const { root } = await send('DOM.getDocument', { depth: -1 });
      const { nodeId } = await send('DOM.querySelector', {
        nodeId: root.nodeId,
        selector,
      });
      if (!nodeId) throw new Error('file input not found: ' + selector);
      await send('DOM.setFileInputFiles', { nodeId, files: [filePath] });
    },
  };

  return page;
}
