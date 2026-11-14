import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

// Reuse WXT's bundler so browser tests need no additional dependencies.
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('wxt'))('esbuild');

const frontend = fileURLToPath(new URL('..', import.meta.url));
const chrome = process.env.CHROME_PATH ?? (process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  : 'google-chrome');
const bundle = await build({
  entryPoints: [path.join(frontend, 'tests/highlights.browser.ts')],
  tsconfig: path.join(frontend, 'tsconfig.json'),
  bundle: true, write: false, format: 'iife', platform: 'browser',
});
const profile = await mkdtemp(path.join(tmpdir(), 'isp-highlight-tests-'));
const browser = spawn(chrome, [
  '--headless', '--no-first-run', '--no-default-browser-check',
  '--disable-background-networking', '--disable-component-update',
  '--remote-debugging-pipe', `--user-data-dir=${profile}`,
], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
let buffer = '';
let nextId = 0;
let errors = '';
const pending = new Map();
browser.stderr.on('data', (chunk) => { errors += chunk; });
browser.stdio[4].on('data', (chunk) => {
  buffer += chunk;
  let end;
  while ((end = buffer.indexOf('\0')) !== -1) {
    const message = JSON.parse(buffer.slice(0, end));
    buffer = buffer.slice(end + 1);
    const request = pending.get(message.id);
    if (!request) continue;
    pending.delete(message.id);
    if (message.error) request.reject(new Error(JSON.stringify(message.error)));
    else request.resolve(message.result);
  }
});
const fail = (error) => {
  for (const request of pending.values()) request.reject(error);
  pending.clear();
};
browser.on('error', fail);
browser.on('exit', (code) => fail(new Error(`Chrome exited (${code}): ${errors}`)));
function send(method, params = {}, sessionId) {
  return new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    browser.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
  });
}
const timeout = setTimeout(() => {
  fail(new Error(`Browser tests timed out: ${errors}`));
  browser.kill();
}, 20000);
try {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Page.bringToFront', {}, sessionId);
  const { frameTree } = await send('Page.getFrameTree', {}, sessionId);
  const { executionContextId } = await send('Page.createIsolatedWorld', {
    frameId: frameTree.frame.id, worldName: 'isp-content-script-tests',
  }, sessionId);
  const result = await send('Runtime.evaluate', {
    expression: bundle.outputFiles[0].text + '\n;globalThis.highlightTestResult',
    awaitPromise: true, returnByValue: true, contextId: executionContextId,
  }, sessionId);
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? JSON.stringify(result.exceptionDetails));
  for (const passed of result.result.value) console.log(`PASS ${passed}`);
} finally {
  clearTimeout(timeout);
  if (browser.pid && browser.exitCode === null && browser.signalCode === null) {
    const exited = new Promise((resolve) => browser.once('exit', resolve));
    browser.kill();
    await exited;
  }
  await rm(profile, { recursive: true, force: true });
}
