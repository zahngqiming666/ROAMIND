import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const root = fileURLToPath(new URL('../', import.meta.url));
const kit = join(root, 'mobile-review');
const built = join(kit, 'build');

function available(port) {
  return new Promise((yes, no) => {
    const probe = createServer();
    probe.once('error', error => error.code === 'EADDRINUSE' ? yes(false) : no(error));
    probe.listen(port, '127.0.0.1', () => probe.close(() => yes(true)));
  });
}

async function isThisReview(port, instance) {
  try {
    const response = await fetch('http://127.0.0.1:' + port + '/health', {
      signal: AbortSignal.timeout(700), redirect: 'error'
    });
    if (!response.ok) return false;
    const data = await response.json();
    return data.service === 'roamind-review' && data.instance === instance;
  } catch {
    return false;
  }
}

function show(port, open) {
  const url = 'http://127.0.0.1:' + port + '/review/#custom';
  console.log('游心手机审稿　' + url);
  if (!open) return;
  const [command, ...args] = process.platform === 'win32' ? ['rundll32.exe', 'url.dll,FileProtocolHandler', url]
    : [process.platform === 'darwin' ? 'open' : 'xdg-open', url];
  const browser = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true });
  browser.on('error', () => console.error('请在浏览器打开上面的审稿地址。'));
  browser.unref();
}

async function run() {
  const { values } = parseArgs({ options: { port: { type: 'string' }, db: { type: 'string' }, open: { type: 'boolean' } } });
  const port = Number(values.port ?? '43862');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('端口范围为 1–65535。');
  const database = resolve(values.db ?? join(root, 'work', 'mobile-review', 'review.sqlite'));
  const build = spawnSync(process.execPath, [join(kit, 'build.mjs')], { cwd: root, stdio: 'inherit' });
  if (build.error) throw build.error;
  if (build.status !== 0) throw new Error('手机稿构建失败。');

  const hash = createHash('sha256').update(built).update('\0').update(database);
  for (const name of ['review-server.mjs', 'review-data.mjs', 'itinerary-model.js', '游心手机审稿.html', '分享阅读器.html', 'demo-share.json']) {
    hash.update('\0' + name + '\0').update(readFileSync(join(built, name)));
  }
  const instance = hash.digest('hex');
  const limit = values.port === undefined ? Math.min(port + 9, 65535) : port;
  for (let candidate = port; candidate <= limit; candidate++) {
    if (!(await available(candidate))) {
      if (await isThisReview(candidate, instance)) return show(candidate, values.open);
      continue;
    }
    const server = join(built, 'review-server.mjs');
    process.env.ROAMIND_REVIEW_INSTANCE = instance;
    process.argv = [process.execPath, server, '--port', String(candidate), '--db', database];
    await import(pathToFileURL(server).href);
    for (let i = 0; i < 30; i++) {
      if (await isThisReview(candidate, instance)) return show(candidate, values.open);
      await delay(100);
    }
    throw new Error('审稿服务启动后未通过当前构建的健康检查。');
  }
  throw new Error('端口已占用。请用 --port 指定空闲端口。');
}

run().catch(error => { console.error(error.message); process.exit(1); });
