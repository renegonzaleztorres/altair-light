/**
 * Assets check
 *
 * Processes every public stylesheet and script in the active space and renders
 * every public page, the way the server does, and reports what would not work:
 * assets that fail to process or contain template errors, @@ASSET_ links to
 * missing files, invalid paths or loops, assets that cannot be hashed because
 * they use @@VAR_TIMESTAMP, and files whose names the hashed route reserves.
 * Run by `pnpm assets:check` (assets-check-cli.js), in CI or before a deploy.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { isAssetPath, parseHashedAssetPath } from './asset-store.js';

// listAssetFiles : public .css and .js files under the space, as space-relative paths;
// skips "_" and "." entries (private and hidden), node_modules and the skipped folders
export const listAssetFiles = async (spacePath, { skip = [] } = {}) => {
  const skipped = new Set(skip.map((item) => item.replace(/^\/+|\/+$/g, '')));
  const files = [];
  const visit = async (directory, prefix) => {
    const entries = await fs.readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('_') || entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (skipped.has(relative)) continue;
      if (entry.isDirectory()) await visit(path.join(directory, entry.name), relative);
      else if (entry.isFile() && isAssetPath(relative)) files.push(relative);
    }
  };
  await visit(spacePath, '');
  return files.sort();
};

const issueKey = (issue) => `${issue.level}\0${issue.path}\0${issue.message}`;

// checkAssets : run the check against a prepared app (await app.prepare() first)
export const checkAssets = async (app) => {
  const issues = [];
  const seen = new Map();
  const add = (issue) => {
    const key = issueKey(issue);
    if (seen.has(key)) {
      const existing = seen.get(key);
      if (issue.from && !existing.from.includes(issue.from)) existing.from.push(issue.from);
      return;
    }
    const entry = { ...issue, from: issue.from ? [issue.from] : [] };
    seen.set(key, entry);
    issues.push(entry);
  };
  const collected = [];
  app.assetIssues = collected;
  const drain = (from) => {
    for (const issue of collected.splice(0)) add({ ...issue, from: issue.from ?? from });
  };

  const assets = [];
  try {
    const files = await listAssetFiles(app.activeSpacePath, { skip: [app.settings.publicLocation] });
    for (const file of files) {
      if (parseHashedAssetPath(file)) {
        add({ level: 'warning', path: file, message: 'has a name the hashed asset route reserves (name.<12 hex digits>.css or .js), so it cannot be requested; rename it' });
        continue;
      }
      try {
        const asset = await app.assetStore.get(file);
        for (const message of asset.messages) add({ level: 'error', path: file, message });
        if (asset.timeSensitive) add({ level: 'warning', path: file, message: 'uses @@VAR_TIMESTAMP or @@VAR_TS, so it cannot be hashed; pages link it by its plain name' });
        assets.push({ path: file, hash: asset.timeSensitive ? null : asset.hash, bytes: Buffer.byteLength(asset.body) });
      } catch (error) {
        add({ level: 'error', path: file, message: `could not be processed: ${error.message}` });
      }
      drain(null);
    }

    const pages = await app.listPublicPages();
    for (const route of pages) {
      try {
        await app.renderHTMLBody(route === '/' ? 'home' : route.slice(1));
      } catch (error) {
        add({ level: 'error', path: `${app.settings.pagesLocation}${route === '/' ? '/home' : route}.html`, message: `could not be rendered: ${error.message}` });
      }
      drain(route);
    }

    return {
      ok: !issues.some((issue) => issue.level === 'error'),
      assets,
      pages: pages.length,
      issues
    };
  } finally {
    app.assetIssues = null;
  }
};

const formatBytes = (bytes) => (bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`);

// formatReport : the result as lines for the terminal
export const formatReport = (result, { space, nodeEnv, minify }) => {
  const lines = [`Checked ${result.assets.length} asset(s) and ${result.pages} page(s) in ${space} (${nodeEnv}, MINIFY=${minify})`];
  const width = Math.max(0, ...result.assets.map((asset) => asset.path.length));
  for (const asset of result.assets) {
    lines.push(`  ${asset.path.padEnd(width)}  ${asset.hash ?? 'not hashed  '}  ${formatBytes(asset.bytes)}`);
  }
  for (const [level, label, mark] of [['error', 'Errors', '✖'], ['warning', 'Warnings', '!']]) {
    const matching = result.issues.filter((issue) => issue.level === level);
    if (matching.length === 0) continue;
    lines.push('', `${label}:`);
    for (const issue of matching) {
      const from = issue.from.length > 0 ? ` (from ${issue.from.join(', ')})` : '';
      lines.push(`  ${mark} ${issue.path} ${issue.message}${from}`);
    }
  }
  lines.push('', result.ok ? 'Assets OK.' : 'Assets check failed.');
  return lines;
};
