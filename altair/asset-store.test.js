import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import AssetStore, { contentHash, hashedAssetPath, isAssetPath, parseHashedAssetPath } from './asset-store.js';

// fixture : a store whose assets are plain files in a temporary folder; an asset's body is
// its file, with each "+name" line replaced by that other asset's hash (a nested get)
const fixture = async ({ now } = {}) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'altair-assets-'));
  const runs = [];
  const store = new AssetStore({
    now,
    process: async (assetPath) => {
      runs.push(assetPath);
      const file = path.join(root, assetPath);
      await store.recordFile(file);
      let body = await readFile(file, 'utf8');
      for (const [line, linked] of [...body.matchAll(/^\+(.+)$/gm)]) body = body.replace(line, (await store.get(linked)).hash);
      return { body, timeSensitive: body.includes('TIMESTAMP') };
    }
  });
  const write = (name, contents) => writeFile(path.join(root, name), contents);
  return { store, runs, write, root, cleanup: () => rm(root, { recursive: true, force: true }) };
};

test('hashed names map to and from asset paths', () => {
  assert.equal(contentHash('body{}'), contentHash('body{}'));
  assert.match(contentHash('body{}'), /^[0-9a-f]{12}$/);
  assert.equal(hashedAssetPath('css/styles.css', '0123456789ab'), 'css/styles.0123456789ab.css');
  assert.equal(hashedAssetPath('js/app.min.js', '0123456789ab'), 'js/app.min.0123456789ab.js');
  assert.deepEqual(parseHashedAssetPath('js/app.min.0123456789ab.js'), { assetPath: 'js/app.min.js', hash: '0123456789ab' });
  assert.equal(parseHashedAssetPath('css/styles.css'), null);
  assert.equal(parseHashedAssetPath('css/styles.0123456789AB.css'), null);
  assert.equal(parseHashedAssetPath('css/styles.0123456789a.css'), null);
  assert.equal(isAssetPath('js/a.js'), true);
  assert.equal(isAssetPath('js/a.json'), false);
});

test('an asset is processed once per version and again when a file it was read from changes', async () => {
  const { store, runs, write, cleanup } = await fixture();
  try {
    await write('a.css', 'one');
    const first = await store.get('a.css');
    assert.equal(first.hash, contentHash('one'));
    assert.equal((await store.get('a.css')).hash, first.hash);
    assert.deepEqual(runs, ['a.css']);

    await write('a.css', 'version two');
    const second = await store.get('a.css');
    assert.equal(second.hash, contentHash('version two'));
    assert.deepEqual(runs, ['a.css', 'a.css']);
    assert.equal(store.version('a.css', first.hash).body, 'one', 'the previous version is kept by hash');
  } finally {
    await cleanup();
  }
});

test('invalidate drops current versions but keeps them by hash; two previous versions are kept', async () => {
  const { store, runs, write, cleanup } = await fixture();
  try {
    const hashes = [];
    for (const body of ['v1', 'v22', 'v333', 'v4444']) {
      await write('a.js', body);
      store.invalidate('test');
      hashes.push((await store.get('a.js')).hash);
    }
    assert.equal(runs.length, 4);
    assert.equal(store.version('a.js', hashes[0]), null, 'only two previous versions are kept');
    assert.equal(store.version('a.js', hashes[1]).body, 'v22');
    assert.equal(store.version('a.js', hashes[2]).body, 'v333');

    store.invalidate('test');
    assert.equal(store.version('a.js', hashes[3]).body, 'v4444', 'the invalidated version is available by hash');
    assert.equal((await store.get('a.js')).hash, hashes[3]);
    assert.equal(runs.length, 5, 'invalidation means processing again');
    assert.equal(store.version('a.js', hashes[1]).body, 'v22', 'an invalidation with no change keeps the older versions');
    assert.deepEqual(store.stats(), { assets: 1, previous: 2, bytes: 'v4444'.length + 'v333'.length + 'v22'.length, generation: 5 });
  } finally {
    await cleanup();
  }
});

test('a linked asset is part of the asset that links it', async () => {
  const { store, write, cleanup } = await fixture();
  try {
    await write('lib.js', 'lib one');
    await write('app.js', 'import\n+lib.js');
    const before = await store.get('app.js');
    assert.equal(before.body, `import\n${contentHash('lib one')}`);
    await write('lib.js', 'lib version two');
    const after = await store.get('app.js');
    assert.notEqual(after.hash, before.hash, 'changing the linked file changes the outer hash');
  } finally {
    await cleanup();
  }
});

test('a loop of links is refused, and nested requests never wait on each other', async () => {
  const { store, write, cleanup } = await fixture();
  try {
    await write('a.js', '+b.js');
    await write('b.js', '+a.js');
    await assert.rejects(store.get('a.js'), (error) => error.code === 'ALT_ASSET_CYCLE' && /a\.js → b\.js → a\.js/.test(error.message));
    await assert.rejects(Promise.all([store.get('a.js'), store.get('b.js')]), { code: 'ALT_ASSET_CYCLE' });
  } finally {
    await cleanup();
  }
});

test('simultaneous requests share one run; failures are not kept', async () => {
  const { store, runs, write, cleanup } = await fixture();
  try {
    await write('a.css', 'shared');
    const results = await Promise.all([store.get('a.css'), store.get('a.css'), store.get('a.css')]);
    assert.equal(runs.length, 1);
    assert.ok(results.every((result) => result === results[0]));

    await assert.rejects(store.get('missing.css'), { code: 'ENOENT' });
    await assert.rejects(store.get('missing.css'), { code: 'ENOENT' });
    assert.equal(store.inFlight.size, 0);
  } finally {
    await cleanup();
  }
});

test('a file that changes while it is read, or a time-sensitive asset, is not kept', async () => {
  const { store, runs, write, root, cleanup } = await fixture();
  try {
    await write('a.css', 'before');
    const original = store.process;
    store.process = async (assetPath) => {
      const result = await original(assetPath);
      await writeFile(path.join(root, assetPath), 'changed meanwhile');
      return result;
    };
    const result = await store.get('a.css');
    assert.equal(result.cacheable, false);
    store.process = original;
    assert.equal((await store.get('a.css')).body, 'changed meanwhile');

    await write('b.js', 'TIMESTAMP');
    assert.equal((await store.get('b.js')).timeSensitive, true);
    await store.get('b.js');
    assert.equal(runs.filter((name) => name === 'b.js').length, 2, 'processed on every request');
  } finally {
    await cleanup();
  }
});

test('a missing piece and the new year both mean processing again', async () => {
  let now = new Date(2026, 11, 31, 23, 59);
  const { store, runs, write, root, cleanup } = await fixture({ now: () => now });
  try {
    const original = store.process;
    store.process = async (assetPath) => {
      await store.recordFile(path.join(root, 'piece.css'));
      return original(assetPath);
    };
    await write('a.css', 'a');
    await store.get('a.css');
    await store.get('a.css');
    assert.equal(runs.length, 1);
    await write('piece.css', 'now it exists');
    await store.get('a.css');
    assert.equal(runs.length, 2, 'a piece that appears is a change');

    now = new Date(2027, 0, 1, 0, 0);
    await store.get('a.css');
    assert.equal(runs.length, 3);
  } finally {
    await cleanup();
  }
});
