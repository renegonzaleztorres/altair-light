import assert from 'node:assert/strict';
import { utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

import { ASSET_IMMUTABLE, contentHash } from './asset-store.js';
import { checkAssets } from './assets-check.js';
import WebServer from './altair.js';
import { createExtensionTestServer } from './test/helpers.js';

const PAGE = '<link href="@@ASSET_css/styles.css" rel="stylesheet"><script src="@@ASSET_js/app.js"></script>';
const FILES = {
  'css/styles.css': '/* @@VAR_YEAR */\n@@ELEM_css/_parts/_base.css',
  'css/_parts/_base.css': 'body { color: black; }',
  'js/app.js': 'console.log("app");'
};

// site : a test server whose asset problems are collected instead of logged
const site = async ({ pages = { 'home.html': PAGE }, files = FILES, nodeEnv = 'production', settings = {}, App } = {}) => {
  const server = await createExtensionTestServer({ pages, files, settings: { nodeEnv, ...settings }, ...(App ? { App } : {}) });
  server.server.assetIssues = [];
  const links = async (pathname = '/') => {
    const html = await (await server.request(pathname)).text();
    return [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map((match) => match[1]);
  };
  const write = async (name, contents) => {
    const file = path.join(server.activePath, name);
    await writeFile(file, contents);
    const later = new Date(Date.now() + 5000);
    await utimes(file, later, later); // a clearly newer modification time, whatever the file system's resolution
  };
  return { ...server, links, write, issues: () => server.server.assetIssues };
};

test('pages link hashed names; the current hash is cached for a year and the plain name is revalidated', async () => {
  const { request, links, cleanup } = await site();
  try {
    const [css, js] = await links();
    assert.match(css, /^\/css\/styles\.[0-9a-f]{12}\.css$/);
    assert.match(js, /^\/js\/app\.[0-9a-f]{12}\.js$/);

    const hashed = await request(css);
    assert.equal(hashed.status, 200);
    assert.equal(hashed.headers.get('cache-control'), ASSET_IMMUTABLE);
    assert.equal(hashed.headers.get('content-type'), 'text/css; charset=UTF-8');
    const body = await hashed.text();
    assert.match(body, /body \{ color: black; \}/);
    assert.equal(css, `/css/styles.${contentHash(body)}.css`, 'the name carries the hash of what is served');

    const plain = await request('/css/styles.css');
    assert.equal(plain.headers.get('cache-control'), 'no-cache');
    assert.equal(await plain.text(), body);
    const etag = plain.headers.get('etag');
    const revalidated = await request('/css/styles.css', { headers: { 'If-None-Match': etag } });
    assert.equal(revalidated.status, 304);

    const head = await request(js, { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(head.headers.get('content-type'), 'application/javascript; charset=UTF-8');
    assert.equal(await head.text(), '');

    const unknown = await request('/css/styles.0123456789ab.css');
    assert.equal(unknown.status, 200, 'an unknown hash gets the current file');
    assert.equal(unknown.headers.get('cache-control'), 'no-cache');
    assert.equal(await unknown.text(), body);
  } finally {
    await cleanup();
  }
});

test('after a change pages link the new hash, and the old hash still gets the old file', async () => {
  const { request, links, write, server, cleanup } = await site({ settings: { enableRouteCache: true } });
  try {
    const [before] = await links();
    const oldBody = await (await request(before)).text();

    await write('css/_parts/_base.css', 'body { color: rebeccapurple; }');
    assert.equal((await links())[0], before, 'the route cache still holds the page until it is cleared');
    server.invalidateRouteCache('test-deploy');
    const [after] = await links();
    assert.notEqual(after, before);

    const current = await request(after);
    assert.equal(current.headers.get('cache-control'), ASSET_IMMUTABLE);
    assert.match(await current.text(), /rebeccapurple/);
    const previous = await request(before);
    assert.equal(previous.headers.get('cache-control'), ASSET_IMMUTABLE, 'a previous version is still exactly that version');
    assert.equal(await previous.text(), oldBody);
  } finally {
    await cleanup();
  }
});

test('without the route cache a changed file is noticed on the next request', async () => {
  const { links, write, cleanup } = await site();
  try {
    const [before] = await links();
    await write('css/_parts/_base.css', 'body { color: teal; }');
    assert.notEqual((await links())[0], before);
  } finally {
    await cleanup();
  }
});

test('a DATA reload changes the hash of assets that use DATA values', async () => {
  const files = { ...FILES, 'js/app.js': 'const brand = "@@VAR_brand";' };
  const { links, write, server, cleanup } = await site({ files });
  try {
    await write('data/DATA.json', JSON.stringify({ brand: 'one' }));
    await server.loadDataFile();
    server.invalidateRouteCache('data-change');
    const [, before] = await links();
    await write('data/DATA.json', JSON.stringify({ brand: 'two' }));
    await server.loadDataFile();
    server.invalidateRouteCache('data-change');
    assert.notEqual((await links())[1], before);
  } finally {
    await cleanup();
  }
});

test('development links hashed names too, and never caches', async () => {
  const { request, links, cleanup } = await site({ nodeEnv: 'development' });
  try {
    const [css] = await links();
    assert.match(css, /^\/css\/styles\.[0-9a-f]{12}\.css$/);
    for (const url of [css, '/css/styles.css', '/css/styles.0123456789ab.css']) {
      const response = await request(url);
      assert.equal(response.status, 200, url);
      assert.equal(response.headers.get('cache-control'), 'no-store', url);
    }
  } finally {
    await cleanup();
  }
});

test('@@ASSET_ inside a script links other scripts by hash, so imports are hashed too', async () => {
  const files = {
    'js/app.js': 'import { greet } from "@@ASSET_js/lib/greet.js";\nconst chart = () => import("@@ASSET_js/chart.js");',
    'js/lib/greet.js': 'export const greet = () => "hi";',
    'js/chart.js': 'export default 1;'
  };
  const { request, links, write, cleanup } = await site({ pages: { 'home.html': '<script type="module" src="@@ASSET_js/app.js"></script>' }, files });
  try {
    const [app] = await links();
    const body = await (await request(app)).text();
    const [greet] = body.match(/\/js\/lib\/greet\.[0-9a-f]{12}\.js/);
    assert.match(body, /\/js\/chart\.[0-9a-f]{12}\.js/);
    assert.equal((await request(greet)).headers.get('cache-control'), ASSET_IMMUTABLE);

    await write('js/lib/greet.js', 'export const greet = () => "hello";');
    const [appAfter] = await links();
    assert.notEqual(appAfter, app, 'changing an imported file changes the importing file');
  } finally {
    await cleanup();
  }
});

test('assets that cannot be hashed are linked by their plain names and reported', async () => {
  const pages = {
    'home.html': [
      '@@ASSET_js/stamp.js', '@@ASSET_js/missing.js', '@@ASSET_js/loop-a.js',
      '@@ASSET_js/_private.js', '@@ASSET_pages/home.html', '@@ASSET_../outside.js'
    ].join('\n')
  };
  const files = {
    'js/stamp.js': 'const built = "@@VAR_TIMESTAMP";',
    'js/loop-a.js': 'import "@@ASSET_js/loop-b.js";',
    'js/loop-b.js': 'import "@@ASSET_js/loop-a.js";'
  };
  const { request, cleanup, issues, server } = await site({ pages, files });
  try {
    const lines = (await (await request('/')).text()).split('\n');
    assert.equal(lines[0], '/js/stamp.js');
    assert.equal(lines[1], '/js/missing.js');
    assert.match(lines[2], /^\/js\/loop-a\.[0-9a-f]{12}\.js$/, 'the outer file still gets a hash; the link that closes the loop does not');
    assert.deepEqual(lines.slice(3), ['UNDEFINED', 'UNDEFINED', 'UNDEFINED']);

    const messages = issues().map((issue) => `${issue.level} ${issue.path} ${issue.message.split(',')[0]}`);
    assert.ok(messages.includes('warning js/stamp.js uses @@VAR_TIMESTAMP or @@VAR_TS'), messages.join('\n'));
    assert.ok(messages.includes('error js/missing.js does not exist'), messages.join('\n'));
    assert.ok(messages.some((message) => /^error js\/loop-a\.js is in a loop of @@ASSET_ links \(js\/loop-a\.js → js\/loop-b\.js → js\/loop-a\.js\)/.test(message)), messages.join('\n'));
    assert.ok(messages.includes('error js/_private.js is not a public .css or .js file path in the active space'));

    const stamp = await request('/js/stamp.js');
    const first = await stamp.text();
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert.notEqual(await (await request('/js/stamp.js')).text(), first, 'processed on every request');
    assert.equal(server.assetStore.entries.has('js/stamp.js'), false);
  } finally {
    await cleanup();
  }
});

test('invalid, private and missing asset requests are 404s; processing errors are 500s', async () => {
  const files = { ...FILES, 'js/_private.js': 'secret', 'js/broken.js': 'const = ;' };
  const { request, cleanup } = await site({ files, settings: { minify: true } });
  try {
    for (const url of ['/js/_private.js', '/js/_private.0123456789ab.js', '/js/missing.js', '/js/missing.0123456789ab.js', '/css/_parts/_base.css']) {
      assert.equal((await request(url)).status, 404, url);
    }
    assert.equal((await request('/js/broken.js')).status, 500);
    const minified = await (await request('/js/app.js')).text();
    assert.equal(minified, 'console.log("app");');
  } finally {
    await cleanup();
  }
});

test('extension transforms and global replacements see the plain asset path', async () => {
  const seen = [];
  class App extends WebServer {
    async applyGlobalReplacements({ content, type, routePath }) {
      if (type !== 'html') seen.push(`${type} ${routePath}`);
      return content;
    }
  }
  const { links, cleanup } = await site({ App });
  try {
    await links();
    assert.deepEqual(seen.sort(), ['css /css/styles.css', 'js /js/app.js']);
  } finally {
    await cleanup();
  }
});

test('the assets check reports processing errors, broken links and reserved names', async () => {
  const pages = { 'home.html': PAGE, 'about.html': '<script src="@@ASSET_js/gone.js"></script>' };
  const files = {
    ...FILES,
    'js/stamp.js': '"@@VAR_TS"',
    'js/broken.js': 'const = ;',
    'js/parts.js': '@@ELEM_js/_missing.js',
    'js/old.0123456789ab.js': 'reserved',
    'public/vendor/lib.js': 'not processed'
  };
  const { server, cleanup } = await site({ pages, files, settings: { minify: true } });
  try {
    const result = await checkAssets(server);
    assert.equal(result.ok, false);
    assert.equal(result.pages, 2);
    assert.deepEqual(result.assets.map((asset) => asset.path), ['css/styles.css', 'js/app.js', 'js/parts.js', 'js/stamp.js']);
    const summary = result.issues.map((issue) => `${issue.level} ${issue.path} ${issue.from.join(',')}`);
    assert.deepEqual(summary, [
      'error js/broken.js ',
      'warning js/old.0123456789ab.js ',
      'error js/parts.js ',
      'warning js/stamp.js ',
      'error js/gone.js /about'
    ]);
    assert.equal(server.assetIssues, null, 'collection ends with the check');
  } finally {
    await cleanup();
  }
});
