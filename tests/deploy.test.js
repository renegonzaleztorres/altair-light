import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

// Checks deploy/restart-paths: that a deploy script using it restarts for code
// and config changes only, and that no file the server may load is left out.

const projectRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const restartPathsFile = path.join(projectRoot, 'deploy', 'restart-paths');

const git = (cwd, ...args) => spawnSync('git', ['-c', 'core.hooksPath=/dev/null', ...args], { cwd, encoding: 'utf8' });
const gitMissing = git(projectRoot, '--version').status !== 0 && 'git is not installed';
const notARepository = gitMissing || (git(projectRoot, 'rev-parse', '--is-inside-work-tree').stdout.trim() !== 'true' && 'the project is not a git repository');

// pathspecs : the lines a deploy script passes to git, skipping blank lines and # comments
const pathspecs = async () => (await readFile(restartPathsFile, 'utf8'))
  .split('\n')
  .map((line) => line.trim())
  .filter((line) => line !== '' && !line.startsWith('#'));

test('a deploy restarts for code and config changes only', { skip: gitMissing }, async () => {
  const specs = await pathspecs();
  const repository = await mkdtemp(path.join(os.tmpdir(), 'altair-deploy-'));
  const write = async (relativePath, contents) => {
    await mkdir(path.dirname(path.join(repository, relativePath)), { recursive: true });
    await writeFile(path.join(repository, relativePath), contents);
  };
  const commit = (message) => {
    assert.equal(git(repository, 'add', '-A').status, 0);
    const result = git(repository, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', message);
    assert.equal(result.status, 0, result.stderr);
  };

  const restart = [
    'index.js',
    'altair/http-server.js',
    'altair/media-publisher-cli.js',
    'web-app/web-app.js',
    'web-app/extensions/members/members.js',
    'extensions/seo/seo.js',
    'extensions/_shared/config.js',
    'config/default.json',
    'config/production.json',
    'package.json',
    'pnpm-lock.yaml',
    '.nvmrc'
  ];
  const noRestart = [
    'README.md',
    'ARCHITECTURE.md',
    'LICENSE',
    '.env.example',
    'docs/README.md',
    'docs/guides/setup.md',
    'deploy/restart-paths',
    'deploy/README.md',
    'altair/README.md',
    'altair/CHANGELOG.md',
    'altair/http-server.test.js',
    'altair/test/helpers.js',
    'extensions/seo/README.md',
    'extensions/seo/seo.test.js',
    'extensions/forms/install.js',
    'extensions/forms/starter/pages/contact.html',
    'web-app/extensions/members/members.test.js',
    'tests/site.test.js',
    'spaces/kinetic/pages/home.html',
    'spaces/kinetic/data/DATA.json',
    'spaces/kinetic/public/build/tailwind.css',
    'spaces/kinetic/.altair/media-publication.json'
  ];

  try {
    assert.equal(git(repository, 'init', '-q').status, 0);
    for (const file of [...restart, ...noRestart]) await write(file, 'first\n');
    commit('base');

    const restarts = async (file) => {
      await write(file, 'second\n');
      commit(`change ${file}`);
      // The deploy script's check: git diff --quiet exits with 1 when a listed path changed
      const result = git(repository, 'diff', '--quiet', 'HEAD~1', 'HEAD', '--', ...specs);
      assert.ok(result.status === 0 || result.status === 1, result.stderr);
      return result.status === 1;
    };

    for (const file of restart) assert.equal(await restarts(file), true, `${file} should need a restart`);
    for (const file of noRestart) assert.equal(await restarts(file), false, `${file} should not need a restart`);
  } finally {
    await rm(repository, { recursive: true, force: true });
  }
});

test('every JavaScript and JSON file the server may load is listed', { skip: notARepository }, async () => {
  // Exclusions (":!") are deliberate, so only the listed paths count here: a file
  // under a listed folder passes even when excluded; a file in a new place fails
  const listed = (await pathspecs()).filter((spec) => !spec.startsWith(':'));
  const lines = (result) => result.stdout.split('\n').filter(Boolean);

  const code = lines(git(projectRoot, 'ls-files', '--',
    '*.js', '*.mjs', '*.cjs', '*.json',
    ':!spaces/', ':!tests/', ':!docs/', ':!deploy/', ':!WORKBENCH/', ':!*.test.js', ':!altair/test/'));
  const covered = new Set(lines(git(projectRoot, 'ls-files', '--', ...listed)));
  const missing = code.filter((file) => !covered.has(file));

  assert.ok(code.includes('index.js'));
  assert.deepEqual(missing, [], `add these to deploy/restart-paths, or exclude them there with ":!": ${missing.join(', ')}`);
});
