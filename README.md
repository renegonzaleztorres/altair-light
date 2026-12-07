# altair-light

Altair Light is a foundational, minimalist Node.js web server framework designed for **AI-assisted development**. Fork this repository, configure it, and use AI assistants and tools to generate websites and applications by working with Altair-Light's primitives and component system.

**Source code**: https://github.com/renegonzaleztorres/altair-light.git

## Philosophy

Altair Light is built on a simple premise: **fork, configure, prompt, build**.

1. **Fork** this repository to create your own foundation
2. **Configure** application settings and deployment environment variables
3. **Prompt** AI assistants and tools to generate pages, components, and features
4. **Build** using Altair-Light's primitives and conventions — let the AI assistant generate and manage all the code

The framework provides a structured foundation with clear conventions, making it easy for AI assistants to understand your project structure and generate code that fits seamlessly into your application.

## Prerequisites

- **Node.js**: >= 24 < 25 (the `.nvmrc` selects Node.js 24)
- **pnpm**: 12.8.1 (pinned by `packageManager` in `package.json`)

### One-time Local Setup

If Node.js 24 is not already installed on your computer, run these commands
once. These commands assume that [nvm](https://github.com/nvm-sh/nvm) is
installed. Corepack reads the project's `packageManager` field and provides the
pinned pnpm version:

```sh
nvm install 24
nvm use 24
corepack enable
pnpm --version
```

Alternatively, install the pinned version directly with
`npm install --global pnpm@12.8.1`.

You do not need to repeat this setup for each altair-light project. Use
`nvm use` and `pnpm install` in each newly cloned project instead.

The `packageManager` field belongs to the application repository. New Altair
Light forks inherit pnpm 12.8.1 as the recommended default, but an application
may pin another pnpm version that is compatible with its Node.js version and
dependencies. When changing the pin, verify or regenerate `pnpm-lock.yaml` with
the selected pnpm version and run the application's tests before committing the
toolchain change.

## Getting Started

### Fork and Configure

1. **Fork this repository** to create your own foundation:
   
   If you want your fork to use a different name:
   - Fork the repo normally on GitHub
   - Open Settings → Repository name in your fork
   - Rename it to whatever you prefer (example: my-app)
   - Clone your renamed fork

2. **Configure for your project**:
   - Update `package.json` with your project name, version, description, author and license
   - Update `CHANGELOG.md` with your project name and dates
   - Adjust `config/default.json` with your settings
   - Use the existing `kinetic` space or create your own space in `spaces/`
   - Choose your project's license, keeping Altair-Light's notice (see [License your project](#license-your-project))
   - Modify `README.md` (this file) to reflect your project!

   See [Make It Your Own](#make-it-your-own) for everything a project can change.

### Make It Your Own

Once forked, the project is yours. Altair-Light's pages, layout and styling are
a starting point, not a fixed design. Change them as much as the project needs.

**Yours to change freely:**

| Area | Files | What to do |
| --- | --- | --- |
| Pages | `spaces/kinetic/pages/` | Replace `home.html` with your home page, add pages, and restyle `_404.html` and `_500.html` |
| Page shell | `spaces/kinetic/globals/_header.html`, `_footer.html` | Change the `<body>` and `<main>` structure, the layout, and the footer content |
| Head | `spaces/kinetic/globals/_head.html` | Title, description, favicon links, fonts and other `<head>` tags |
| Navigation | `spaces/kinetic/globals/_nav.html` | Your site's menu (it starts as a placeholder) |
| Components and templates | `spaces/kinetic/components/`, `templates/` | Add your own; `altair-banner` is sample content to replace or delete |
| CSS and JavaScript | `spaces/kinetic/css/`, `js/` | Your styles and scripts; Tailwind design tokens go in `css/_tailwind.css` |
| Content and data | `spaces/kinetic/data/` | `DATA.json` values, plus your own JSON (`altair.json` is sample content) |
| Static files | `spaces/kinetic/public/` | Your images and favicon; the Altair-Light favicon and star chart are samples |
| Application code | `web-app/`, `config/default.json` | Custom routes, hooks and which extensions are active |
| Tests | `tests/` | Add tests for your routes, pages and content |
| Project docs | `README.md`, `ARCHITECTURE.md`, `CHANGELOG.md`, `package.json`, `docs/` | Describe your project rather than Altair-Light |
| Deploy script | `deploy/deploy.js` | Replace the placeholder with your deploy; run it with `pnpm site:deploy` (see [deploy/README.md](./deploy/README.md)) |
| Deploy rules | `deploy/restart-paths` | Add any new place the server loads code from, so deploys know to restart (see [deploy/README.md](./deploy/README.md)) |
| License | `LICENSE` | Your project's own terms, which may be proprietary (see [License your project](#license-your-project)) |

Rename or replace the `kinetic` space if you like; `ACTIVE_SPACE` selects it.
If you change the layout or templates while Tailwind is on, run
`pnpm css:build` before committing (see [Tailwind CSS](#tailwind-css)).

**Shared with Altair-Light, so change with care:**

- `altair/` is the versioned framework module. Leave it unedited and take its
  updates from upstream; local changes there turn every framework upgrade into
  a manual merge. Customize through `web-app/` and extensions instead.
- `extensions/` holds the first-party extensions. Configure them in
  `config/default.json`, or turn them off, rather than editing them. If you
  need different behavior, write your own extension (see
  [extensions/README.md](extensions/README.md)). Some come with starter
  files that an installer adds to your project, such as a contact form:
  `pnpm extension:add forms`.

**Rewrite this README for your project.** It currently documents Altair-Light
itself. Replace the title, introduction, Philosophy and Astronomy sections with
your project's name, purpose and requirements, and keep the setup,
configuration, testing and deployment sections that still apply, updated with
your own details: environment variables, custom routes, extensions in use,
hosting and deploy steps. Keep the links to `altair/README.md` and
`altair/ARCHITECTURE.md` so the framework stays documented. Record your
project's architecture and custom behavior in `ARCHITECTURE.md`.

#### License your project

Altair-Light is MIT licensed. Your project can use any license, including a
proprietary one, but the MIT License requires keeping Altair-Light's copyright
and permission notice with the code you started from:

- **`altair/LICENSE`** covers the framework module. Leave it in place.
- **Root `LICENSE`** covers the rest of Altair-Light (`web-app/`,
  `extensions/`, the starter space, tests and tooling). To keep your project
  MIT, add your own copyright line below the existing one. For other terms,
  including proprietary ones, first move the current `LICENSE`, unchanged, to
  a file such as `LICENSES/altair-light.txt`, then write your own `LICENSE`.
- **`package.json`**: set `license` to match, for example `"UNLICENSED"` for
  proprietary code, and add `"private": true` so it can't be published to npm
  by mistake.

### Installation

1. **Install dependencies**:

   ```sh
   nvm use
   node -v
   pnpm install
   ```

2. **Create environment file**:
   Create a `.env` file in the project root (see [Configuration](#configuration) section below for details)

3. **Verify configuration**:
   Ensure `/config/default.json` exists; it may be empty (`{}`). The project
   version is the `version` in `package.json`.

## Quick Start

Start the development server:

```sh
pnpm start
```

The server will start on **http://localhost:3000** unless `HOST` or `PORT` selects another address.

Use `.env` for local `HOST` and `PORT` values. In production, set them through
PM2, systemd, Docker, or the hosting platform.

## Configuration

### Environment Variables (.env)

Create a `.env` file in the project root (copy from `.env.example`):

```dotenv
NODE_ENV="development"
APP_NAME="<PROJECT_NAME>"
HOST="127.0.0.1"
PORT=3000
ACTIVE_SPACE="spaces/kinetic"
PUBLIC_LOCATION="public"
PAGES_LOCATION="pages"
MEDIA_LOCATION="media"
MEDIA_CDN_FALLBACK=false
MEDIA_CDN_BASE_URL=""
MEDIA_PUBLISH_ENABLED=false
MEDIA_PUBLISH_PROVIDER="s3-compatible"
MEDIA_PUBLISH_BUCKET=""
MEDIA_PUBLISH_ENDPOINT=""
MEDIA_PUBLISH_REGION=""
MEDIA_PUBLISH_FORCE_PATH_STYLE=false
MEDIA_PUBLISH_VERIFY_PUBLIC=false
MEDIA_PUBLISH_REMOVE_LOCAL=false
MEDIA_PUBLISH_ACCESS_KEY_ID=""
MEDIA_PUBLISH_SECRET_ACCESS_KEY=""
MEDIA_PUBLISH_SESSION_TOKEN=""
DATA_LOCATION="data"
DATA_FILE="DATA.json"
ENABLE_DATA_WATCH=true
ENABLE_ROUTE_CACHE=false
ROUTE_CACHE_MAX_ENTRIES=250
ROUTE_CACHE_WATCH=true
ROUTE_CACHE_QUIET_MS=250
ROUTE_CACHE_MAX_BATCH_MS=2000
ROUTE_CACHE_RECONCILE=false
ROUTE_CACHE_RECONCILE_MS=30000
ROUTE_CACHE_DEBUG=false
ROUTE_CACHE_IGNORED_COOKIES=""
MINIFY=true
DEBUG=true
ENABLE_WEBSOCKET=false
WEBSOCKET_PATH="/ws"
WEBSOCKET_HEARTBEAT_MS=30000
WEBSOCKET_SESSION_TTL_SECS=3600
WEBSOCKET_ALLOWED_ORIGINS=""
SHUTDOWN_TIMEOUT_MS=10000
```

**Variable Descriptions:**
- `NODE_ENV` — Selects `config/<NODE_ENV>.json`; defaults to `development`
- `HOST` — HTTP bind address. Defaults to `127.0.0.1` for local/loopback access only; recommended for production behind Nginx or another reverse proxy. Set to `0.0.0.0` only when all IPv4 interfaces must be reachable, such as in Docker, containers, VMs, or LAN development.
- `PORT` — HTTP listening port; defaults to `3000` and must be an integer from 1 to 65535
- `APP_NAME` — Your project's application name
- `ACTIVE_SPACE` — Path to the working "space" or directory where app files are sourced from
- `PUBLIC_LOCATION` — Directory under ACTIVE_SPACE that acts as the public root for static assets
- `PAGES_LOCATION` — Subdirectory under ACTIVE_SPACE containing HTML pages that map to routes
- `MEDIA_LOCATION` — Managed media directory beneath `PUBLIC_LOCATION`; defaults to `media`
- `MEDIA_CDN_FALLBACK` / `MEDIA_CDN_BASE_URL` — Optional missing-local-media redirect to a validated CDN origin
- `MEDIA_PUBLISH_*` — Explicit CLI publisher configuration for S3-compatible storage; disabled by default
- `MEDIA_PUBLISH_ACCESS_KEY_ID`, `MEDIA_PUBLISH_SECRET_ACCESS_KEY`, and optional `MEDIA_PUBLISH_SESSION_TOKEN` — Provider-neutral secrets passed only to the media publisher; global AWS credential variables are not used
- `DATA_LOCATION` — Subdirectory under ACTIVE_SPACE containing DATA files
- `DATA_FILE` — JSON file containing data
- `ENABLE_DATA_WATCH` — If `true`, watch for changes and reload DATA_FILE
- `ENABLE_ROUTE_CACHE` — Enables the bounded, in-memory cache for public file-backed HTML routes; defaults to `false`
- `ROUTE_CACHE_MAX_ENTRIES` — Maximum cached pages per process; defaults to `250`
- `ROUTE_CACHE_WATCH` — Watches the complete active space and invalidates cached pages after settled changes
- `ROUTE_CACHE_QUIET_MS` / `ROUTE_CACHE_MAX_BATCH_MS` — Control how rapid deployment changes are grouped
- `ROUTE_CACHE_RECONCILE` — Enables an optional recurring metadata scan to catch missed filesystem events
- `ROUTE_CACHE_RECONCILE_MS` — Reconciliation interval, from 5 seconds to 1 hour; defaults to 30 seconds
- `ROUTE_CACHE_DEBUG` — Logs safe route-cache hits, misses, stores, bypasses, coalescing, revalidation, eviction, skipped admission, and invalidation without logging response or private request data
- `ROUTE_CACHE_IGNORED_COOKIES` — Optional comma-separated exact names or trailing-prefix patterns that do not make an otherwise public page bypass caching; defaults to empty, so every cookie bypasses
- `MINIFY` — If `true`, CSS and JS assets will be minified during build or serve
- `DEBUG` — If `true`, debug output will be printed to the console
- `ENABLE_WEBSOCKET` — If `true`, start WebSocket server on the HTTP server
- `WEBSOCKET_PATH` — WebSocket endpoint path (default: `/ws`)
- `WEBSOCKET_HEARTBEAT_MS` — Ping interval in ms for dead connection detection (default: `30000`)
- `WEBSOCKET_SESSION_TTL_SECS` — TTL in seconds for disconnected sessions (default: `3600`)
- `WEBSOCKET_ALLOWED_ORIGINS` — Origin policy: `""` reject all (default), `"*"` allow all, `"same-origin"`, or comma-separated whitelist
- `SHUTDOWN_TIMEOUT_MS` — How long shutdown waits for requests in progress before closing their connections (default: `10000`); under systemd set `TimeoutStopSec` a little above it

#### Media configuration reference

| Variable | Default | Accepted value and purpose |
| --- | --- | --- |
| `MEDIA_LOCATION` | `media` | Safe relative directory beneath `PUBLIC_LOCATION`, such as `media` or `assets/media`. |
| `MEDIA_CDN_FALLBACK` | `false` | Boolean. After a local miss, redirect eligible media `GET` and `HEAD` requests to the configured CDN. |
| `MEDIA_CDN_BASE_URL` | None | Public HTTPS origin such as `https://media.example.com`; paths, queries, fragments, and embedded credentials are rejected. Local HTTP is allowed only for localhost testing. |
| `MEDIA_PUBLISH_ENABLED` | `false` | Boolean. Enables the explicit `media:publish` command. |
| `MEDIA_PUBLISH_PROVIDER` | `s3-compatible` | The only v1 adapter and accepted value. Supports AWS S3, Cloudflare R2, and compatible object storage. |
| `MEDIA_PUBLISH_BUCKET` | None | Required destination bucket when publishing. |
| `MEDIA_PUBLISH_ENDPOINT` | Empty | Empty uses the standard AWS S3 endpoint. R2 and other providers supply their S3 API origin. |
| `MEDIA_PUBLISH_REGION` | None | Required when publishing; use the actual AWS region or `auto` for R2. |
| `MEDIA_PUBLISH_FORCE_PATH_STYLE` | `false` | Boolean. Enable only for an S3-compatible provider that requires path-style bucket addressing. |
| `MEDIA_PUBLISH_VERIFY_PUBLIC` | `false` | Boolean. Also verify public delivery through `MEDIA_CDN_BASE_URL` after storage verification. |
| `MEDIA_PUBLISH_REMOVE_LOCAL` | `false` | Boolean. Remove each local file once it is published and verified through the CDN. Requires `MEDIA_PUBLISH_VERIFY_PUBLIC=true` and `MEDIA_CDN_FALLBACK=true`. |
| `MEDIA_PUBLISH_ACCESS_KEY_ID` | None | Required provider-neutral publisher access-key ID. |
| `MEDIA_PUBLISH_SECRET_ACCESS_KEY` | None | Required provider-neutral publisher secret key. |
| `MEDIA_PUBLISH_SESSION_TOKEN` | Empty | Optional token for temporary credentials. |

### Config File

`config/default.json` contains application settings that are safe to commit. It
may be empty (`{}`); this project's turns on the Tailwind extension:

```json
{
  "extensions": {
    "tailwind": {}
  }
}
```

The project version is the `version` in `package.json`. Bump it with
`pnpm version patch|minor|major` when the application code changes; pages can
show it with `@@VAR_VERSION`, and the startup line shows it:
`<PROJECT_NAME> 1.4.2 (Altair 4.5.0) production server listening on …`.
Changes to the space need no version bump: they are picked up without a
restart, and each changed stylesheet or script gets a new hashed name.

Environment-specific files (`development.json`, `production.json`,
`staging.json`) override or extend the defaults selected by `NODE_ENV`. The
complete merged object is available to application code through
`this.settings`; recognized environment variables override equivalent runtime
settings. The finalized settings tree is immutable. Ports and bind addresses
belong in `PORT` and `HOST`, not in `config/`.

### data/DATA.json (Data Cache)

Environment-based JSON configuration with hot-reload capability:

```json
{
  "default": {
    "siteName": "My Site",
    "contact": {"email": "info@example.com"}
  },
  "production": {
    "assetsVersion": "1.0",
    "contact": {"email": "support@production.com"}
  }
}
```

Hot reload follows the configured DATA file path with stat polling, so editor
atomic saves and rsync rename-overwrite deployments continue to be detected
after the original file inode is replaced.

### Tailwind CSS

Altair-Light ships with Tailwind CSS v4 turned on. In development the server
regenerates `public/build/tailwind.css` as templates change; production
serves that committed file and doesn't run Tailwind. Run `pnpm css:build` before
committing template changes; `pnpm test` fails if the file is out of date.

To use a different CSS approach, delete the `tailwind` block from
`config/default.json`. See
[`extensions/tailwind/README.md`](extensions/tailwind/README.md).

Tailwind's version is pinned exactly. To upgrade, change `tailwindcss` and
`@tailwindcss/cli` together, run `pnpm css:build`, and commit the lockfile and
regenerated stylesheet with them; the extension README has the steps.

### Stylesheets and Scripts

Link your stylesheets and scripts with `@@ASSET_`:

```html
<link href="@@ASSET_css/styles.css" rel="stylesheet">
<script src="@@ASSET_js/scripts.js"></script>
```

Pages then link `/css/styles.3f9a1c0b7e42.css`, a name with a hash of the
processed file, so browsers and CDNs can keep it for a year and a deploy that
changes it gets a new URL. Altair processes each file once per version, with
no build step, and notices changed files without a restart. It works the same
for custom CSS, Bootstrap or anything else in `css/` and `js/`, and inside
stylesheets and scripts (`import ... from '@@ASSET_js/lib.js'`). Files in
`public/` are served as they are; put a version in their names
(`vendor/bootstrap-5.3.3.min.css`). The Tailwind stylesheet is linked and
hashed by its extension. See `altair/README.md`, "Hashed Assets".

Check the assets before a deploy, with the environment you deploy:

```sh
NODE_ENV=production pnpm assets:check
```

### HTML Route Cache

When `ENABLE_ROUTE_CACHE=true`, Altair stores final public, file-backed HTML in
the running process after each route is first requested. The cache is lazy,
limited by `ROUTE_CACHE_MAX_ENTRIES`, and uses least-recently-used eviction.
It is never written to disk and starts empty after a process restart.

Requests with a query string, cookie, or authorization header bypass the
shared cache. Custom routes, errors, redirects, and pages using
`@@VAR_TIMESTAMP` or `@@VAR_TS` are not cached. Eligible responses include an
ETag and `Cache-Control: no-cache`, allowing browsers and CDNs to revalidate
with a small `304 Not Modified` response.

With `ROUTE_CACHE_WATCH=true`, one active-space watcher batches kinetic edits,
reloads DATA.json safely, and clears the page cache once. It subsumes
`ENABLE_DATA_WATCH`, so two DATA observers are never started. If full-space
watching is disabled, `ENABLE_DATA_WATCH=true` retains the specialized DATA
watcher, but other kinetic changes require `reloadActiveSpace()` or a Unix
`SIGHUP`. Optional snapshot reconciliation adds periodic metadata scans for
uncontrolled in-place deployments.

### Managed Media and CDN Publishing

Use stable root-relative references such as `/media/images/team.jpg`. Local
files belong under
`<ACTIVE_SPACE>/<PUBLIC_LOCATION>/<MEDIA_LOCATION>` and are served normally.
Media bytes remain outside Git. Because `.gitignore` cannot read environment
variables, update its managed-media rule if `PUBLIC_LOCATION` or
`MEDIA_LOCATION` differs from the included defaults.

For media-heavy sites, configure the S3-compatible publisher for AWS S3 or
Cloudflare R2, preview its work, and then publish:

```sh
pnpm media:publish -- --dry-run
pnpm media:publish
```

The verified publication manifest is derived from the selected active space at
`<ACTIVE_SPACE>/.altair/media-publication.json`. The publisher uploads only new
or byte-changed files, retains remote-only files, streams large objects, and
exits without adding memory or background work to the web server.

By default, local files stay after publishing. On a server whose disk should
not keep media, such as a development instance on a cloud VPS, set
`MEDIA_PUBLISH_REMOVE_LOCAL=true`: each run then removes the local copy of
every published file once the manifest records it. It requires
`MEDIA_PUBLISH_VERIFY_PUBLIC=true` and `MEDIA_CDN_FALLBACK=true` with one
`MEDIA_CDN_BASE_URL`, so a file is removed only after the CDN serves it and
requests for it are redirected there. Media is not in Git, so the bucket then
holds the only copy: turn on bucket versioning or backups first.

With `MEDIA_CDN_FALLBACK=true`, a missing local `/media/...` `GET` or `HEAD`
receives a safe `307` to `MEDIA_CDN_BASE_URL`. Local files always win. In
performance-sensitive production deployments, route `/media/*` directly to the
object store's public delivery domain at the edge so requests bypass Altair.

Publish and verify required media before activating content that references it.
See [the Altair module documentation](./altair/README.md#media-publishing-and-cdn-delivery)
for provider settings, security constraints, and operational details.

## Testing

- `pnpm test` runs the Altair framework, extension and application tests.
- `pnpm test:altair` runs only tests belonging to the Altair framework.
- `pnpm test:extensions` runs the tests under `extensions/` and `web-app/extensions/`.
- `pnpm test:app` runs only application tests under `tests/`.

The Altair HTTP tests use a minimal test-only server and do not execute the
application's root `index.js` or custom `WebApp` startup behavior.

### Project tests (`tests/`)

`tests/` belongs to this project. Altair's own tests stay in `altair/` and
extension tests in `extensions/`, so updating Altair never touches `tests/`.
The folder is tracked in Git.

- Any file ending in `.test.js` anywhere under `tests/` (subfolders included)
  runs with `pnpm test:app` and as part of `pnpm test`.
- Tests use Node's built-in `node:test` and `node:assert`; there is no test
  framework to install.
- Requests go to the app in memory with `app.app.request(url)`, so no port is
  opened and tests run in milliseconds.

`tests/site.test.js` is the starter smoke test. It renders the real active
space through the real `WebApp` and finds what to check by itself, so it works
unchanged whatever pages and asset layout a project has:

- **Every public page** in `pages/` (as listed by `listPublicPages()`, so
  `_`-prefixed files are left out) returns `200` with no `UNDEFINED` and no
  unresolved `@@` tag.
- **Every local stylesheet and script** those pages reference
  (`<link rel="stylesheet" href>` and `<script src>`) returns `200` with no
  `UNDEFINED` or unresolved tag. This covers CSS and JavaScript rendered by
  Altair and static files in `public/`, wherever they live. External URLs
  (CDNs, analytics), inline scripts and commented-out tags are skipped. A
  project without CSS or JavaScript passes this check with nothing to test.
- **An unknown page** returns the `404` page.

Each page and asset is reported as its own subtest, so a failure names it, for
example `/about` or `/assets/missing.css (from /)`. If a page intentionally
does not answer `200` (for example, a custom route redirects or protects it),
add its path to `SKIP_PAGES` at the top of the file. Otherwise the file needs
no changes.

Add your own test files next to it, for example `tests/routes/api.test.js` or
`tests/content/blog.test.js`.

**Helpers** in `altair/test/helpers.js`:

| Helper | Use it to |
| --- | --- |
| `createTestSettings({ ... })` | Build settings for the real `WebApp` and the real active space. Uses Altair defaults plus the values you pass, with `NODE_ENV=development`; it does not read `.env` or `config/*.json`. |
| `createExtensionTestServer({ pages, files, data, App, ... })` | Build a throwaway space in a temporary folder, for testing a route, template or extension without touching real content. Returns `{ request, cleanup }`. |

A minimal test of a real page (change `/` to any page in your space):

```js
import assert from 'node:assert/strict';
import test from 'node:test';
import { createTestSettings } from '../altair/test/helpers.js';
import WebApp from '../web-app/web-app.js';

test('the home page renders', async () => {
  const app = new WebApp({ settings: createTestSettings({ enableDataWatch: false }) });
  await app.setupExtensions();
  await app.prepare(); // everything start() does except watching and listening
  try {
    const response = await app.app.request('http://altair.test/');
    assert.equal(response.status, 200);
  } finally {
    await app.shutdown();
  }
});
```

A test of a custom route against a throwaway space:

```js
import assert from 'node:assert/strict';
import test from 'node:test';
import WebServer from '../altair/altair.js';
import { createExtensionTestServer } from '../altair/test/helpers.js';

test('the health route answers', async () => {
  class App extends WebServer {
    additionalRoutes() {
      this.app.get('/api/health', (context) => context.json({ ok: true }));
    }
  }
  const { request, cleanup } = await createExtensionTestServer({ App });
  try {
    assert.deepEqual(await (await request('/api/health')).json(), { ok: true });
  } finally {
    await cleanup();
  }
});
```

**When to run them.** Tests run before a deploy, never in the live release:
not in the directory the running site is served from, and not against the
running process. The tests start no server and need no local environment
beyond Node.js 24 and `pnpm install`; they run inside one Node process in
seconds. So they can run in any of these places:

- **CI** (recommended): on every push, so a deploy only takes a commit that
  passed. No local machine is needed.
- **A local machine**, from a clean checkout of the commit being shipped.
- **The production host, in a separate release directory**, such as
  `releases/<commit>`: install all dependencies, run the checks, run
  `pnpm prune --prod`, start the release, wait for `/readyz`, then switch the
  current-release symlink. This costs some CPU on the host while the checks
  run.

1. Before every code deploy, run `pnpm test` and
   `NODE_ENV=production pnpm assets:check` in one of those places, against the
   exact code and content being shipped, and stop the deploy if either fails.
2. Content-only deploys (pages, includes, DATA.json synced without a code
   release) are where broken includes and `UNDEFINED` come from, so run at
   least `pnpm test:app` before syncing.
3. After deploying, check production over HTTP instead: wait for `/readyz` to
   answer `200`, request `/` and a few key pages, and roll back if any fail.
   `/readyz` answers `503 {"status":"failed"}` when `DATA.json` could not be
   loaded, so a deploy script can stop at once instead of waiting out its time
   limit. See "Health Checks" in [the Altair module documentation](./altair/README.md#health-checks).
4. To decide whether a deploy needs a server restart, check the changed files
   against [`deploy/restart-paths`](./deploy/restart-paths) with one
   `git diff --quiet` (see [deploy/README.md](./deploy/README.md)). Content
   under `spaces/`, docs and tests are picked up or ignored without one.

## Documentation

- **[ARCHITECTURE.md](./ARCHITECTURE.md)** — This project’s application architecture, custom integration, content model, and deployment decisions
- **[altair/ARCHITECTURE.md](./altair/ARCHITECTURE.md)** — Versioned Altair module internals and framework extension contract
- **[altair/README.md](./altair/README.md)** — Altair module documentation
- **[extensions/README.md](./extensions/README.md)** — Opt-in extensions (such as Google Analytics) and how to write one

## License

[MIT](./LICENSE)

## Astronomy

**Altair in the night sky**, designated as Alpha Aquilae, is a prominent star located in the constellation Aquila, known as the Eagle. It is the brightest star in this constellation and ranks as the twelfth brightest star in the night sky, with an apparent magnitude of 0.77. Altair is approximately 16.7 light-years from Earth.
