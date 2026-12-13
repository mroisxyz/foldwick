// A dependency-free browser QA driver over the Chrome DevTools Protocol. It launches the
// Chromium already on this machine, opens one page, waits for a condition, optionally presses
// keys, checks the screen-reader status line, collects console errors and saves a screenshot.
//
//   node qa/browser.mjs --url http://localhost:8080/?shot=run --wait "window.__shotReady === true" --out screenshots/1-run.png
//   node qa/browser.mjs --url http://localhost:8080/ --press Space,KeyP --expect "Paused."

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
  `${process.env.LOCALAPPDATA}/ms-playwright/chromium-1255/chrome-win64/chrome.exe`,
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
];

function findChrome() {
  for (const candidate of CHROME_CANDIDATES) {
    if (candidate && existsSync(candidate)) return candidate;
  }
  throw new Error('No Chrome or Chromium found: set CHROME_PATH');
}

function parseArgs(argv) {
  const args = { width: 1280, height: 720, timeout: 20000, delay: 250, press: [], clicks: [], expect: null, wait: null, out: null, url: null, format: 'png', quality: 88, evalExpr: null, profile: false };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const value = argv[i + 1];
    if (flag === '--url') { args.url = value; i += 1; }
    else if (flag === '--out') { args.out = value; i += 1; }
    else if (flag === '--wait') { args.wait = value; i += 1; }
    else if (flag === '--expect') { args.expect = value; i += 1; }
    else if (flag === '--press') { args.press = value.split(',').filter(Boolean); i += 1; }
    else if (flag === '--click') { args.clicks.push(value); i += 1; }
    else if (flag === '--eval') { args.evalExpr = value; i += 1; }
    else if (flag === '--profile') { args.profile = true; }
    else if (flag === '--format') { args.format = value; i += 1; }
    else if (flag === '--quality') { args.quality = Number(value); i += 1; }
    else if (flag === '--width') { args.width = Number(value); i += 1; }
    else if (flag === '--height') { args.height = Number(value); i += 1; }
    else if (flag === '--timeout') { args.timeout = Number(value); i += 1; }
    else if (flag === '--delay') { args.delay = Number(value); i += 1; }
    else throw new Error(`unknown flag ${flag}`);
  }
  if (!args.url) throw new Error('--url is required');
  return args;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const KEY_TABLE = {
  Space: { key: ' ', code: 'Space', vk: 32 },
  Enter: { key: 'Enter', code: 'Enter', vk: 13 },
  KeyP: { key: 'p', code: 'KeyP', vk: 80 },
  KeyF: { key: 'f', code: 'KeyF', vk: 70 },
  KeyB: { key: 'b', code: 'KeyB', vk: 66 },
  KeyM: { key: 'm', code: 'KeyM', vk: 77 },
  KeyR: { key: 'r', code: 'KeyR', vk: 82 },
  ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', vk: 38 },
  ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', vk: 40 },
  ArrowLeft: { key: 'ArrowLeft', code: 'ArrowLeft', vk: 37 },
  ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', vk: 39 },
};

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const chrome = findChrome();
  const userDataDir = mkdtempSync(join(tmpdir(), 'foldwick-chrome-'));
  const child = spawn(chrome, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-extensions',
    '--hide-scrollbars',
    '--mute-audio',
    '--force-device-scale-factor=1',
    `--window-size=${args.width},${args.height}`,
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ], { stdio: 'ignore' });

  try {
    const portFile = join(userDataDir, 'DevToolsActivePort');
    let port = 0;
    for (let i = 0; i < 100 && port === 0; i += 1) {
      if (existsSync(portFile)) {
        const lines = readFileSync(portFile, 'utf8').split('\n');
        port = Number(lines[0]);
      } else await sleep(100);
    }
    if (!port) throw new Error('Chromium never opened its debugging port');

    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent('about:blank')}`, { method: 'PUT' })).json();
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = () => reject(new Error('websocket failed'));
    });

    let nextId = 1;
    const pending = new Map();
    const errors = [];
    ws.onmessage = (message) => {
      const data = JSON.parse(message.data);
      if (data.id && pending.has(data.id)) {
        const { resolve, reject } = pending.get(data.id);
        pending.delete(data.id);
        if (data.error) reject(new Error(data.error.message));
        else resolve(data.result);
        return;
      }
      if (data.method === 'Runtime.exceptionThrown') {
        const details = data.params.exceptionDetails;
        errors.push(`exception: ${details.exception?.description ?? details.text}`);
      } else if (data.method === 'Runtime.consoleAPICalled' && data.params.type === 'error') {
        errors.push(`console.error: ${data.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
      } else if (data.method === 'Log.entryAdded' && data.params.entry.level === 'error') {
        errors.push(`log: ${data.params.entry.text}`);
      }
    };

    function send(method, params = {}) {
      const id = nextId;
      nextId += 1;
      ws.send(JSON.stringify({ id, method, params }));
      return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
    }

    async function evaluate(expression) {
      const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      return result.result?.value;
    }

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Log.enable');
    await send('Emulation.setDeviceMetricsOverride', {
      width: args.width,
      height: args.height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await send('Page.navigate', { url: args.url });

    const condition = args.wait ?? "document.readyState === 'complete' && location.href !== 'about:blank'";
    const started = Date.now();
    let ready = false;
    while (Date.now() - started < args.timeout) {
      try {
        if (await evaluate(condition)) { ready = true; break; }
      } catch {
        // The page may be between documents; ask again.
      }
      await sleep(100);
    }
    if (!ready) throw new Error(`timed out waiting for: ${condition}`);
    await sleep(args.delay);

    let profileTop = null;
    if (args.profile) {
      await send('Profiler.enable');
      await send('Profiler.start');
      await sleep(2000);
      const { profile } = await send('Profiler.stop');
      const counts = new Map();
      for (const node of profile.nodes) {
        const name = node.callFrame.functionName || '(anonymous)';
        const url = node.callFrame.url ? node.callFrame.url.split('/').pop() : '';
        const key = url ? `${name} [${url}]` : name;
        counts.set(key, (counts.get(key) ?? 0) + (node.hitCount ?? 0));
      }
      profileTop = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18).map(([name, hits]) => `${name}: ${hits}`);
    }

    for (const spec of args.clicks) {
      const [x, y] = spec.split(',').map(Number);
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
      await sleep(300);
    }
    for (const code of args.press) {
      const key = KEY_TABLE[code];
      if (!key) throw new Error(`unknown key ${code}`);
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: key.key, code: key.code, windowsVirtualKeyCode: key.vk, nativeVirtualKeyCode: key.vk });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: key.key, code: key.code, windowsVirtualKeyCode: key.vk, nativeVirtualKeyCode: key.vk });
      await sleep(300);
    }
    await sleep(args.delay);

    const status = await evaluate("document.getElementById('status')?.textContent ?? ''");
    const title = await evaluate('document.title');
    const evalResult = args.evalExpr ? await evaluate(args.evalExpr) : null;
    if (args.expect && !String(status).includes(args.expect)) {
      errors.push(`status line ${JSON.stringify(status)} does not include ${JSON.stringify(args.expect)}`);
    }
    if (args.out) {
      const shot = await send('Page.captureScreenshot', {
        format: args.format,
        ...(args.format === 'jpeg' ? { quality: args.quality } : {}),
        fromSurface: true,
      });
      writeFileSync(args.out, Buffer.from(shot.data, 'base64'));
    }

    console.log(JSON.stringify({ title, status, errors, out: args.out, eval: evalResult, profile: profileTop }, null, 2));
    if (errors.length > 0) process.exitCode = 1;
    ws.close();
  } finally {
    child.kill();
    await sleep(300);
    try { rmSync(userDataDir, { recursive: true, force: true }); } catch { /* Chromium may still hold a file; the temp folder can wait. */ }
  }
}

main().catch((error) => {
  console.error(`browser QA: ${error.message}`);
  process.exit(1);
});
