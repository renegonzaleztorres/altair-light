import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import WebServer from './altair.js';
import { checkAssets, formatReport } from './assets-check.js';
import { loadSettings } from './settings.js';

const usage = `Altair assets check

Processes every public stylesheet and script in the active space and renders
every public page, as the server does, and reports what would not work.
Run it with the environment you deploy (for example NODE_ENV=production).

Usage:
  pnpm assets:check
  pnpm assets:check -- --json

Options:
  --json     Emit one structured JSON result
  --help     Show this help
`;

const main = async () => {
  const { values } = parseArgs({ options: { json: { type: 'boolean' }, help: { type: 'boolean' } } });
  if (values.help) {
    console.log(usage);
    return;
  }

  // With --json, stdout carries only the result; server and extension logs go to stderr
  const print = console.log;
  if (values.json) console.log = (...args) => console.error(...args);

  const settings = loadSettings();
  // The project's web app, so its extensions and overrides shape the output as they do when serving
  const webAppPath = path.join(settings.appRootPath, 'web-app', 'web-app.js');
  const App = existsSync(webAppPath) ? (await import(pathToFileURL(webAppPath).href)).default : WebServer;
  const app = new App({ settings });
  try {
    await app.prepare();
    const result = await checkAssets(app);
    if (values.json) print(JSON.stringify(result));
    else print(formatReport(result, { space: settings.activeSpace, nodeEnv: settings.nodeEnv, minify: settings.minify }).join('\n'));
    if (!result.ok) process.exitCode = 1;
  } finally {
    await app.shutdown();
  }
};

try {
  await main();
} catch (error) {
  if (process.argv.includes('--json')) console.log(JSON.stringify({ ok: false, error: error.message }));
  else console.error(`Assets check failed: ${error.message}`);
  process.exitCode = 1;
}
