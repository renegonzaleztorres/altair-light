import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import WebServer from './altair.js';
import { createExtensionTestServer, createTestSettings } from './test/helpers.js';

const getAvailablePort = async () => {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  server.close();
  await once(server, 'close');
  return port;
};

// startSpace : a temporary active space with the given DATA.json text, started on a free loopback port
const startSpace = async ({ data = '{}', App = WebServer, settings = {} } = {}) => {
  const appRootPath = await mkdtemp(path.join(os.tmpdir(), 'altair-health-'));
  const spacePath = path.join(appRootPath, 'space');
  for (const directory of ['pages', 'public', 'data']) {
    await mkdir(path.join(spacePath, directory), { recursive: true });
  }
  await writeFile(path.join(spacePath, 'pages', 'home.html'), '<!doctype html><title>Home</title>');
  const dataPath = path.join(spacePath, 'data', 'DATA.json');
  if (data !== null) await writeFile(dataPath, data);

  const port = await getAvailablePort();
  const server = new App({ settings: createTestSettings({
    appRootPath,
    activeSpace: 'space',
    enableDataWatch: false,
    debug: false,
    host: '127.0.0.1',
    port,
    ...settings
  }) });
  await server.start();

  const url = (pathname) => `http://127.0.0.1:${port}${pathname}`;
  const cleanup = async () => {
    await server.shutdown();
    await rm(appRootPath, { recursive: true, force: true });
  };
  return { server, url, dataPath, cleanup };
};

const health = async (response) => ({
  status: response.status,
  body: await response.json(),
  cacheControl: response.headers.get('cache-control')
});

test('a started server is live and ready, and the answers name the state alone', async () => {
  const { url, cleanup } = await startSpace();
  try {
    assert.deepEqual(await health(await fetch(url('/livez'))), {
      status: 200, body: { status: 'ok' }, cacheControl: 'no-store'
    });
    assert.deepEqual(await health(await fetch(url('/readyz'))), {
      status: 200, body: { status: 'ready' }, cacheControl: 'no-store'
    });

    const head = await fetch(url('/readyz'), { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(await head.text(), '');
  } finally {
    await cleanup();
  }
});

test('readiness is "starting" until start() has finished', async () => {
  const { request, cleanup } = await createExtensionTestServer();
  try {
    assert.deepEqual(await health(await request('/readyz')), {
      status: 503, body: { status: 'starting' }, cacheControl: 'no-store'
    });
    assert.equal((await request('/livez')).status, 200);
  } finally {
    await cleanup();
  }
});

test('invalid DATA.json at startup reports "failed" until a reload succeeds', async () => {
  const { server, url, dataPath, cleanup } = await startSpace({ data: '{ not json' });
  try {
    assert.deepEqual(await health(await fetch(url('/readyz'))), {
      status: 503, body: { status: 'failed' }, cacheControl: 'no-store'
    });
    assert.equal((await fetch(url('/livez'))).status, 200);

    await writeFile(dataPath, JSON.stringify({ site: { name: 'Fixed' } }));
    assert.equal(await server.reloadActiveSpace({ reason: 'test' }), true);
    assert.deepEqual((await health(await fetch(url('/readyz')))).body, { status: 'ready' });
  } finally {
    await cleanup();
  }
});

test('a missing DATA.json is not a failure', async () => {
  const { url, cleanup } = await startSpace({ data: null });
  try {
    assert.deepEqual((await health(await fetch(url('/readyz')))).body, { status: 'ready' });
  } finally {
    await cleanup();
  }
});

test('a bad reload after startup keeps the last good data and stays ready', async () => {
  const { server, url, dataPath, cleanup } = await startSpace({ data: JSON.stringify({ site: { name: 'Good' } }) });
  try {
    await writeFile(dataPath, '{ broken');
    assert.equal(await server.reloadActiveSpace({ reason: 'test' }), false);
    assert.deepEqual(server.getDataCache(), { site: { name: 'Good' } });
    assert.deepEqual(await health(await fetch(url('/readyz'))), {
      status: 200, body: { status: 'ready' }, cacheControl: 'no-store'
    });
  } finally {
    await cleanup();
  }
});

test('readiness is "draining" once shutdown begins', async () => {
  const { server, cleanup } = await startSpace();
  try {
    const closing = server.shutdown();
    const response = await server.app.request('http://altair.test/readyz');
    assert.deepEqual(await health(response), {
      status: 503, body: { status: 'draining' }, cacheControl: 'no-store'
    });
    assert.equal((await server.app.request('http://altair.test/livez')).status, 200);
    await closing;
  } finally {
    await cleanup();
  }
});

test('the health paths win over public files, pages and application routes', async () => {
  class App extends WebServer {
    additionalRoutes() {
      this.app.get('/livez', (context) => context.text('application route'));
    }
  }
  const { request, cleanup } = await createExtensionTestServer({
    App,
    pages: {
      'home.html': '<!doctype html><title>Home</title>',
      'readyz.html': '<!doctype html><title>Page</title>'
    },
    files: { 'public/livez': 'public file', 'public/readyz': 'public file' }
  });
  try {
    assert.deepEqual(await (await request('/livez')).json(), { status: 'ok' });
    assert.deepEqual(await (await request('/readyz')).json(), { status: 'starting' });
  } finally {
    await cleanup();
  }
});

test('shutdown lets a request in progress finish', async () => {
  let entered;
  const started = new Promise((resolve) => { entered = resolve; });
  class App extends WebServer {
    additionalRoutes() {
      this.app.get('/slow', async (context) => {
        entered();
        await new Promise((resolve) => setTimeout(resolve, 200));
        return context.text('finished');
      });
    }
  }
  const { server, url, cleanup } = await startSpace({ App });
  try {
    const pending = fetch(url('/slow'));
    await started;
    const closing = server.shutdown();
    const response = await pending;
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('connection'), 'close');
    assert.equal(await response.text(), 'finished');
    const startedAt = Date.now();
    await closing;
    assert.ok(Date.now() - startedAt < 500, 'the finished keep-alive connection does not hold shutdown open');
  } finally {
    await cleanup();
  }
});

test('shutdown closes requests still open after SHUTDOWN_TIMEOUT_MS', async () => {
  let entered;
  const started = new Promise((resolve) => { entered = resolve; });
  class App extends WebServer {
    additionalRoutes() {
      this.app.get('/hang', () => {
        entered();
        return new Promise(() => {});
      });
    }
  }
  const { server, url, cleanup } = await startSpace({ App, settings: { shutdownTimeoutMs: 1000 } });
  try {
    const pending = fetch(url('/hang')).then(() => 'answered', () => 'closed');
    await started;
    const startedAt = Date.now();
    await server.shutdown();
    const elapsed = Date.now() - startedAt;
    assert.ok(elapsed >= 900 && elapsed < 3000, `shutdown took ${elapsed} ms`);
    assert.equal(await pending, 'closed');
  } finally {
    await cleanup();
  }
});
