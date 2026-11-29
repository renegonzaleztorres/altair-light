/**
 * Asset store
 *
 * Keeps each processed stylesheet and script of the active space in memory,
 * with a hash of its content for the file name pages link (@@ASSET_). An
 * asset is processed once per version: before each use the store compares the
 * size, modification time and inode of every file the asset was built from
 * (the asset itself, @@ELEM_ pieces, @@DATA_ files, and assets it links with
 * @@ASSET_), and processes it again when one changed. invalidate() drops every
 * current version (deploys, DATA reloads, SIGHUP); the previous versions of
 * each asset stay available by hash, so pages rendered before a change still
 * get exactly the files they were rendered with.
 */

import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';

export const ASSET_HASH_LENGTH = 12;
export const ASSET_IMMUTABLE = 'public, max-age=31536000, immutable';

const ASSET_EXTENSION = /\.(css|js)$/;
const HASHED_ASSET = new RegExp(`^(.+)\\.([0-9a-f]{${ASSET_HASH_LENGTH}})\\.(css|js)$`);

// contentHash : the first 12 hex digits of the content's SHA-256
export const contentHash = (body) => createHash('sha256').update(body).digest('hex').slice(0, ASSET_HASH_LENGTH);

// isAssetPath : a stylesheet or script path, by extension
export const isAssetPath = (assetPath) => ASSET_EXTENSION.test(assetPath);

// hashedAssetPath : css/styles.css → css/styles.<hash>.css
export const hashedAssetPath = (assetPath, hash) => assetPath.replace(ASSET_EXTENSION, `.${hash}.$1`);

// parseHashedAssetPath : css/styles.<hash>.css → { assetPath: 'css/styles.css', hash }, or null
export const parseHashedAssetPath = (requestPath) => {
  const match = HASHED_ASSET.exec(requestPath);
  return match ? { assetPath: `${match[1]}.${match[3]}`, hash: match[2] } : null;
};

// fileState : what identifies one version of a file; a missing file is a state too,
// so an asset that included a missing piece is processed again once the piece exists
const fileState = async (filePath) => {
  try {
    const stats = await fs.stat(filePath);
    return `${stats.size}:${stats.mtimeMs}:${stats.ino}`;
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return 'missing';
    return `error:${error.code ?? 'unknown'}`;
  }
};

const unchanged = async (files) => {
  const states = await Promise.all([...files].map(async ([filePath, state]) => (await fileState(filePath)) === state));
  return states.every(Boolean);
};

export class AssetCycleError extends Error {
  constructor(chain) {
    super(`@@ASSET_ links form a loop: ${chain.join(' → ')}`);
    this.name = 'AssetCycleError';
    this.chain = chain;
    this.code = 'ALT_ASSET_CYCLE';
  }
}

class AssetStore {

  // process(assetPath) : returns { body, timeSensitive } for one asset; every file it reads
  // must be reported with recordFile() first (Tarazed does this for the files it reads)
  constructor({ process, historySize = 2, now = () => new Date(), readout = () => {} } = {}) {
    if (typeof process !== 'function') throw new Error('AssetStore requires a process function');
    this.process = process;
    this.historySize = historySize;
    this.now = now;
    this.readout = readout;
    this.entries = new Map(); // asset path → current version
    this.history = new Map(); // asset path → previous versions, newest first
    this.stale = new Map(); // asset path → the version invalidate() dropped, until the next one is known
    this.inFlight = new Map(); // asset path → processing promise, shared by top-level requests
    this.tracking = new AsyncLocalStorage();
    this.generation = 0;
  }

  // recordFile : note a file the asset being processed is about to read
  recordFile = async (filePath) => {
    const context = this.tracking.getStore();
    if (!context || context.files.has(filePath)) return;
    context.files.set(filePath, await fileState(filePath));
  };

  // recordMessage : note a template error raised while the asset is processed
  recordMessage = (message) => {
    this.tracking.getStore()?.messages.push(message);
  };

  // processing : the asset currently being processed in this async context, if any
  processing() {
    return this.tracking.getStore()?.assetPath ?? null;
  }

  // get : the current version of an asset, processed when missing or out of date
  async get(assetPath) {
    const parent = this.tracking.getStore();
    if (parent?.stack.includes(assetPath)) throw new AssetCycleError([...parent.stack, assetPath]);

    const entry = this.entries.get(assetPath);
    if (entry && entry.generation === this.generation && entry.year === this.now().getFullYear() && await unchanged(entry.files)) {
      this.merge(parent, entry.files);
      return entry;
    }

    // Only top-level requests share a run: a nested one could wait on a run that waits on it
    if (parent) {
      const result = await this.run(assetPath, parent);
      this.merge(parent, result.files);
      return result;
    }
    let promise = this.inFlight.get(assetPath);
    if (!promise) {
      promise = this.run(assetPath, null);
      this.inFlight.set(assetPath, promise);
      const clear = () => { if (this.inFlight.get(assetPath) === promise) this.inFlight.delete(assetPath); };
      promise.then(clear, clear);
    }
    return promise;
  }

  // run : process an asset once and keep it when nothing changed while it was read
  async run(assetPath, parent) {
    const generation = this.generation;
    const context = { assetPath, stack: [...(parent?.stack ?? []), assetPath], files: new Map(), messages: [] };
    const { body, timeSensitive = false } = await this.tracking.run(context, () => this.process(assetPath));
    const stable = await unchanged(context.files);
    const hash = contentHash(body);
    const result = {
      assetPath,
      body,
      hash,
      etag: `"${hash}"`,
      files: context.files,
      messages: context.messages,
      timeSensitive,
      cacheable: !timeSensitive && stable,
      year: this.now().getFullYear(),
      generation
    };
    if (result.cacheable && generation === this.generation) this.keep(result);
    else this.readout(`skip-store asset=${assetPath} reason=${timeSensitive ? 'time-sensitive' : stable ? 'cache-state-changed' : 'changed-while-read'}`);
    return result;
  }

  keep(result) {
    const previous = this.entries.get(result.assetPath) ?? this.stale.get(result.assetPath);
    if (previous && previous.hash !== result.hash) this.remember(previous);
    this.stale.delete(result.assetPath);
    const versions = this.history.get(result.assetPath);
    if (versions) this.history.set(result.assetPath, versions.filter((version) => version.hash !== result.hash));
    this.entries.set(result.assetPath, result);
    this.readout(`stored asset=${result.assetPath} hash=${result.hash}`);
  }

  remember(version) {
    const versions = (this.history.get(version.assetPath) ?? []).filter((item) => item.hash !== version.hash);
    versions.unshift({ assetPath: version.assetPath, hash: version.hash, body: version.body, etag: version.etag });
    this.history.set(version.assetPath, versions.slice(0, this.historySize));
  }

  merge(parent, files) {
    if (!parent) return;
    for (const [filePath, state] of files) if (!parent.files.has(filePath)) parent.files.set(filePath, state);
  }

  // version : a previous version of an asset by hash, or null
  version(assetPath, hash) {
    const stale = this.stale.get(assetPath);
    if (stale?.hash === hash) return stale;
    return this.history.get(assetPath)?.find((version) => version.hash === hash) ?? null;
  }

  // invalidate : drop every current version; each stays available by hash, and becomes a
  // previous version once the asset is processed again with a different result
  invalidate(reason = 'unspecified') {
    const cleared = this.entries.size;
    this.generation += 1;
    for (const [assetPath, entry] of this.entries) this.stale.set(assetPath, entry);
    this.entries.clear();
    this.inFlight.clear();
    this.readout(`invalidate reason=${reason} assets=${cleared} generation=${this.generation}`);
    return cleared;
  }

  stats() {
    let bytes = 0;
    let previous = 0;
    for (const entry of this.entries.values()) bytes += Buffer.byteLength(entry.body);
    for (const entry of this.stale.values()) {
      previous += 1;
      bytes += Buffer.byteLength(entry.body);
    }
    for (const versions of this.history.values()) {
      previous += versions.length;
      for (const version of versions) bytes += Buffer.byteLength(version.body);
    }
    return { assets: this.entries.size, previous, bytes, generation: this.generation };
  }

  close() {
    this.entries.clear();
    this.stale.clear();
    this.history.clear();
    this.inFlight.clear();
  }

}

export default AssetStore;
