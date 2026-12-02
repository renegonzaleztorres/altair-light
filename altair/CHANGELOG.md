# Altair (module) – Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/)
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html)

## [Unreleased]

## [4.6.0] - 2026-12-01

### Added
- Health routes for process managers, load balancers and deploy scripts. `/livez` answers `200 {"status":"ok"}` whenever the process can respond. `/readyz` answers `200 {"status":"ready"}` once `start()` has finished with DATA loaded, and `503` with `starting` before that, `failed` when the server is listening but `DATA.json` has never loaded (invalid or unreadable; a missing file is not a failure), or `draining` once shutdown begins. A successful reload turns `failed` into `ready`; a bad reload after startup keeps the last good data and stays `ready`
- Both paths are registered before CORS, extension middleware, public files and pages, so nothing in the active space or an extension can take them over. They answer `GET` and `HEAD` with `Cache-Control: no-store` and name the state alone, without versions, uptime or paths
- `SHUTDOWN_TIMEOUT_MS` (default `10000`, valid 1000–600000) bounds shutdown: requests in progress finish, and connections still open after the limit are closed so the process exits before a service manager's stop timeout
- `readiness()` and `healthResponse()` on `HTTPServer`

### Changed
- Once shutdown begins, every response carries `Connection: close`, so a keep-alive connection no longer holds the process open after its last request finishes
- A server that starts with invalid DATA logs a `Health` line saying `/readyz` answers `failed` until DATA loads

## [4.5.1] - 2026-11-29

### Security
- A page URL with repeated slashes, such as `//evil.com/`, redirected to the protocol-relative `//evil.com`, which browsers follow to another site (an open redirect, cacheable as a `301`). Repeated slashes now collapse before the canonical redirect, so it goes to `/evil.com` on this site; `/about//team` redirects to `/about/team`
- Hidden files in the public folder (any path segment starting with `.`, such as `.env`, `.git/` or `.DS_Store`, also when percent-encoded) were served. They now return `404`, as template includes already refuse them; a leading `.well-known/` folder is still served
- Updated `hono` to 4.13.23, `@hono/node-server` to 2.1.11 and `ws` to 8.23.1, fixing the published advisories for the earlier versions, among them middleware bypasses in the router and in `serveStatic`, a `csrf()` gap for `text/ping` requests, and memory exhaustion in `ws` when WebSockets are enabled. The `package.json` ranges now start at these versions

## [4.5.0] - 2026-11-28

### Added
- `@@ASSET_css/styles.css` links a stylesheet or script of the active space under a name that carries a hash of its processed content, such as `/css/styles.3f9a1c0b7e42.css`. It works in pages, components and inside other stylesheets and scripts, so `import` statements and `import()` calls can link hashed files too; a file that links another one gets a new hash when the other one changes
- An asset store keeps each processed stylesheet and script in memory with its hash, instead of processing it on every request. Before each use it compares the size, modification time and inode of every file the asset was built from (the file, its `@@ELEM_` pieces, `@@DATA_` files and linked assets), so a change is noticed without the watcher. A result whose files changed while they were read is not kept
- In production the current hash is served with `Cache-Control: public, max-age=31536000, immutable`. The previous two versions of each asset stay available by hash with the same caching, so pages rendered before a change (open tabs, CDN copies, another server mid-deploy) get exactly the files they were rendered with. Any other hash gets the current file with `no-cache`, and the plain name gets `no-cache` with an ETag and `304` revalidation. Development links the same hashed names and sends every asset with `no-store`
- `pnpm assets:check` processes every public stylesheet and script and renders every public page as the server does, and fails on processing errors, template errors in assets, and `@@ASSET_` links to missing files, invalid paths or loops. It warns about assets that use `@@VAR_TIMESTAMP` and about files whose names the hashed route reserves; `--json` prints one structured result
- Simultaneous requests for an asset that is not processed yet share one processing run
- `settings.appVersion` is the `package.json` version, and the startup line names it with the Altair version: `altair-light 1.4.2 (Altair 4.5.0) production server listening on …`
- Tarazed: `replaceAssetTags()` and a `fileReadCallback` option, awaited with each file's path before Tarazed reads it

### Changed
- `invalidateRouteCache()` also clears the current version of every asset, so the space watcher, DATA reloads, `SIGHUP`, `reloadActiveSpace()` and extensions that call it refresh assets as well as pages. Assets that use `@@VAR_YEAR` are processed again in a new year
- Stylesheets and scripts are read through the same path check as `@@ELEM_`, so a symbolic link whose target is outside the active space is refused
- Names of the form `name.<12 hex digits>.css` or `.js` are reserved for hashed assets: such a request is served as the asset `name.css` or `name.js`
- `additionalVarDefinitions()` and extension `vars`, `transformCSS` and `transformJS` hooks must give the same output for the same files, DATA and settings, as page output already must for the route cache; code whose values change calls `invalidateRouteCache()`. Assets that use `@@VAR_TIMESTAMP` or `@@VAR_TS` are linked by their plain names and processed on every request

### Removed
- The `version` key of `config/default.json`; the project version is the `package.json` version

## [4.4.0] - 2026-11-24

### Added
- `MEDIA_PUBLISH_REMOVE_LOCAL=true` makes `pnpm media:publish` remove each local media file once it is published, for servers whose disk should not keep media, such as a development instance on a cloud VPS. It is off by default and requires `MEDIA_PUBLISH_VERIFY_PUBLIC=true` and `MEDIA_CDN_FALLBACK=true` with the same `MEDIA_CDN_BASE_URL`. Files are removed only after the manifest records them; files from earlier runs are verified again in the bucket and through the CDN first; a file that changed meanwhile is kept; and folders left empty are removed. The CLI reports `Removed locally` (`Would remove locally` on a dry run), and the JSON result has `removed`
- The S3 adapter has `verify()`, the bucket and public-delivery checks that `uploadAndVerify()` runs after each upload

### Changed
- The publisher reads `MEDIA_CDN_FALLBACK` and `MEDIA_CDN_BASE_URL` through the same settings as the server, so an invalid fallback origin now stops the publisher as it stops the server
- The JSON result of `pnpm media:publish -- --json` always includes `removed` (0 unless removal is on)

## [4.3.0] - 2026-11-03

### Security
- WebSocket sessions are issued by the server. `init` now returns a random `session_id` with a `resume_token`; a client resumes a session only by sending both, and the token rotates on every resume. An ID without its token gets a new session, so a client can no longer take over another session (and its queued messages) by sending its ID
- Each WebSocket connection may send `init` once, so repeated `init` messages can no longer leak sessions. Rate limits now apply per connection to every message, including `init` and messages sent before it
- `@@ELEM_` includes are confined to the active space: `@@ELEM_../../.env` and similar paths render `UNDEFINED` with an `Error` readout instead of the file. `@@ELEM_`, `@@DATA_` and `@@REPEAT_` now share one path check that also resolves symbolic links and refuses any `.`-prefixed path segment (`.env`, `.git/`, `.altair/`)

### Changed
- **WebSocket clients must be updated:** send `{ "type": "init" }`, store the returned `session_id` and `resume_token`, and send both to resume. Messages sent before `init` get an error reply and no longer reach `onWsMessage()`, which therefore always receives a `sessionId`. `sendToSession()` and queuing ignore IDs the server never issued
- Pages have one canonical URL: trailing-slash variants (`/about/`) redirect `301` to `/about`, and `/home` redirects to `/`, keeping the query string. Previously both rendered, and with the route cache on, one URL could be served the other's `@@VAR_CURRENTPATH`
- `additionalRoutes()` is registered before the CSS/JS route, so custom routes such as `/api/config.js` are reachable instead of being answered by the asset route
- `WebApp` passes its constructor options to `WebServer`, so tests can supply settings

### Fixed
- `@@ELEM_` parameters and `@@REPEAT_` mappings are read with a brace-aware scanner: JSON may nest, contain `}` inside strings and span lines. Invalid or unterminated parameter JSON is reported as an `Error` readout instead of being silently ignored
- A DATA.json key named `hasOwnProperty` no longer turns every page into a `500`; `__proto__` keys are ignored
- `@@VAR_constructor`, `@@VAR_toString` and other inherited names render `UNDEFINED` instead of native function text
- Media publisher: the first `Ctrl+C` or `SIGTERM` aborts the upload in flight, records finished uploads and releases the lock; a lock left by an exited process on the same host is detected and removed; and a failed or interrupted run now records the uploads that succeeded, so they are not uploaded again
- Space watcher: changes made while a batch is processing now wait for the quiet window (250 ms) instead of the maximum window (2 s), and failed recovery retries back off up to 30 s instead of repeating every 250 ms
- Invalidation reasons are logged as `space-<reason>` instead of `kinetic-<reason>`
- Removed a Terser error check that could never run
- Fixed the starter template's footer include (`globals/_footer.html`)

### Added
- Tests for each fix: `altair/websocket-server.test.js`, `altair/template-safety.test.js`, `altair/routes.test.js`, plus new cases in the media publisher and space watcher suites
- `tests/` is tracked in Git, with `tests/site.test.js` rendering the real active space through `WebApp`

## [4.2.0] - 2026-11-02

### Added
- Added the extension API (version 1) in `altair/extensions.js`. Applications list extensions with `static extensions = [...]`; an extension is active only when its `settings.extensions.<configKey>` block is present. `defineExtension({ name, apiVersion, configKey, setup })` validates and freezes a definition, and `setup(api)` (which may be async) returns hooks: `transformHTML`, `transformCSS`, `transformJS`, `vars`, `contentChanged` and `shutdown`
- The `api` object gives each extension its own config, the frozen application settings, read-only `site.listPages()` and `site.data()`, `env()` for secrets (kept out of `settings`), `log`/`warn`, `addRoute` with route-level middleware, `addMiddleware` and `invalidateRouteCache`
- Startup fails on unknown hooks, duplicate extension names, colliding routes and routes Altair owns (`/`, `*`, `/*`); a setup failure shuts down the extensions already set up
- Added JSDoc types for editor checking with `// @ts-check`, `altair/version.js` (`ALTAIR_VERSION`), `WebServer.listPublicPages()`, `HTTPServer.prepare()`, the `createExtensionTestServer` test helper and the `altair/extensions.test.js` conformance suite

### Changed
- `start()` now sets up extensions before the application's `onSettingsReady`, and delegates the steps before watching and listening to `prepare()`; existing applications without extensions behave as before

## [4.1.3] - 2026-11-02

### Fixed
- Kept the status of `4xx` rejections thrown by Hono middleware: a cross-site POST blocked by `csrf()` now returns `403`, an oversized body under `bodyLimit()` returns `413`, and `basicAuth()` returns `401` with its `WWW-Authenticate` header, where 4.1.2 turned each into a logged `500`. The new `clientError()` keeps the middleware's headers and adds `Cache-Control: no-store`; `5xx` exceptions still go through `serverError()`

### Added
- Added a regression test covering `csrf()`, `bodyLimit()`, `basicAuth()`, `HEAD` requests, and a `5xx` `HTTPException`

## [4.1.2] - 2026-11-02

### Changed
- Loaded optional packages on demand: Terser and CleanCSS on the first minified response when `MINIFY=true`, and the WebSocket module with `ws` only when `ENABLE_WEBSOCKET=true`. With both off (the defaults), server heap after startup and 300 page requests drops from about 16.1 MB to 10.9 MB; the first minified CSS and JS responses take about 20 ms longer while the minifier loads
- `media-publisher-cli` and other modules that import `dependencies.js` no longer load the minifiers or `ws`

### Added
- Added tests that record which optional packages each configuration imports, plus coverage for `MINIFY=true` output and an enabled WebSocket session

## [4.1.1] - 2026-11-02

### Fixed
- Declared the `WebServer` hooks (`routes`, `additionalRoutes`, `renderHTML`, `renderHTMLBody`, `renderCSS`, `renderJS`, `applyGlobalReplacements`, `pageNameValidation`, `varDefinitions`, `additionalVarDefinitions`) as prototype methods so method-syntax overrides are no longer silently ignored and overrides can call `super`; class-field overrides keep working
- Corrected the extension examples in `ARCHITECTURE.md`, documented both override syntaxes, and passed `renderHTML` options through so overridden pages stay route-cacheable

## [4.1.0] - 2026-11-01

### Added
- Added validated `ROUTE_CACHE_IGNORED_COOKIES` exact and trailing-prefix patterns so applications can retain public HTML caching for explicitly non-personalizing cookies while unknown and malformed cookies continue to bypass

### Changed
- Expanded `ROUTE_CACHE_DEBUG` with safe hit, miss, store, bypass, coalescing, `304` revalidation, eviction, skipped-admission, and invalidation diagnostics

## [4.0.0] - 2026-11-01

### Added
- Added one validated, deeply immutable settings tree containing the complete merged application config
- Added optional immutable settings injection for isolated framework and application tests
- Added `onSettingsReady()` as the application initialization boundary for settings-dependent services
- Added isolated startup tests for `.env`, exported environment precedence, environment-specific config selection, and invalid ports
- Added startup lifecycle coverage for listener failures, cleanup, and one-time initialization

### Changed
- Moved `HOST` and `PORT` to validated deployment environment settings and removed `config.localPort`
- Made explicit `main()` startup asynchronous, awaited listener readiness, returned the running WebApp, and added transactional startup cleanup
- Delayed node-config initialization until after dotenv and stopped exporting initialization-sensitive packages through the dependency barrel
- Made normal constructors lightweight by moving fallible configuration and service initialization into `start()`
- Shared settings explicitly with composed cache, watcher, WebSocket, and publisher services
- Documented the application-owned configuration boundary for validating and injecting feature-specific secrets without adding them to framework settings

### Removed
- Removed the legacy `altair/constants.js` settings path in favor of the validated settings loader

## [3.4.1] - 2026-10-25

### Fixed
- Prevented prefix-related `@@VAR_`, `@@ELEM_`, and `@@REPEAT_` tokens from replacing part of longer tokens
- Made pipe characters terminate `@@DATA_` and `@@REPEAT_` tokens consistently
- Added bounded recursion and cycle termination for direct and indirect `@@ELEM_` inclusion loops
- Prevented overlapping media-publisher credentials from bypassing complete CLI error redaction

### Changed
- Standardized all five Tarazed tag families on complete-token replacement semantics independent of token length or appearance order
- Added regression coverage for both prefix orders, parameterized elements, include cycles, token boundaries, and overlapping secrets

## [3.4.0] - 2026-10-25

### Added
- Added a provider-neutral managed media namespace derived from `ACTIVE_SPACE`, `PUBLIC_LOCATION`, and `MEDIA_LOCATION`
- Added the explicit `media:publish` CLI with dry-run and structured JSON output
- Added streamed SHA-256 classification, content-signature validation, a local publication lock, and an atomically written verified manifest
- Added an isolated S3-compatible adapter for AWS S3 and Cloudflare R2 with bounded multipart uploads and remote metadata verification
- Added optional local-miss CDN redirects for safe `GET` and `HEAD` media requests while preserving local static-file precedence
- Added automatic route-watcher exclusions for managed media and `.altair` operational state
- Added framework tests for configuration, path safety, publishing, failure recovery, provider verification, fallback routing, and watcher isolation

### Changed
- Added the modular AWS S3 client, multipart upload helper, and file-signature inspector as publisher dependencies; provider code remains outside the HTTP server import graph
- Publisher credentials use media-specific, provider-neutral environment names and are passed explicitly to the storage adapter
- Media bytes are ignored by Git while `.gitkeep` and the verified publication manifest remain trackable
- Active-space snapshot reconciliation no longer scans managed media or `.altair` state

## [3.3.0] - 2026-10-25

### Added
- Added centralized, conservative `404` and `500` responses with `Cache-Control: no-store`, HTML `X-Robots-Tag: noindex`, correct `HEAD` behavior, and opaque server-error references
- Added optional private `pages/_404.html` and `pages/_500.html` error pages rendered through the normal template pipeline without entering the route cache
- Added minimalist `_404.html` and `_500.html` starter pages to the base kinetic space
- Added `handleMissingPage()` as the application extension point for an intentional missing-HTML-page policy
- Added final Hono not-found and unhandled-error boundaries and framework tests for errors, assets, redirects, path safety, and cache exclusion

### Changed
- Missing or private HTML pages now return `404` by default instead of redirecting to `/`
- Missing or invalid CSS, JavaScript, static files, media, APIs, and other non-page resources now return `404` without being treated as HTML pages
- Unexpected renderer and application failures now return safe `500` responses without exposing internal messages, stack traces, or filesystem paths
- Page-path validation now rejects traversal and underscore-prefixed segments while retaining dotted page names
- The root route continues to map `/` to `pages/home.html`; a missing home page now returns `404`

## [3.2.0] - 2026-10-24

### Added
- Added an optional bounded in-memory cache for successful core file-backed HTML routes
- Added lazy LRU population, concurrent miss coalescing, generation race protection, ETags, and conditional `304` responses
- Added conservative bypasses for queries, cookies, authorization, custom routes, and request-time timestamp variables
- Added a batched full active-space watcher with optional in-memory snapshot reconciliation
- Added `reloadActiveSpace()` and Unix `SIGHUP` handling as deployment reload backstops
- Added validated route-cache environment settings and framework-owned cache/watcher tests

### Changed
- DATA loading now returns structured state and change results while retaining atomic last-known-good behavior
- Full-space watching subsumes DATA observation so only one watcher owns DATA reloads
- Graceful shutdown now closes route-cache, snapshot, reconciliation, recovery, debounce, and retry state idempotently
- Moved the canonical framework architecture into `altair/ARCHITECTURE.md` so it is versioned with the Altair module independently from application architecture

## [3.1.1] - 2026-10-22

### Fixed
- Prevented prefix-related `@@PARAM_` names such as `date` and `dateDisplay` from replacing part of one another
- Prevented prefix-related `@@DATA_` selectors such as `#date` and `#dateDisplay` from replacing part of one another
- Changed DATA-file hot reload to path-based stat polling so atomic-save and rsync rename-overwrite deployments do not strand a watcher on the replaced file inode
- Tracked reload retry timers for graceful shutdown

### Changed
- Separated framework and application test commands into `test:altair` and `test:app`, while keeping `test` as the complete suite
- Isolated Altair HTTP tests from the application's root `index.js` by using a minimal test-only server fixture

## [3.1.0] - 2026-10-03

### Added
- Added `HOST` environment-variable support for selecting the HTTP server's network interface

### Changed
- The HTTP server now defaults to the loopback interface (`127.0.0.1`); deployments that require external-interface access can explicitly set `HOST=0.0.0.0`
- Startup logging now reports the configured host and active port

## [3.0.0] - 2026-08-24

### Changed
- Replaced Express with Hono and `@hono/node-server` for HTTP routing, middleware, static files, and Web Standard responses
- Renamed the framework-specific `express-server.js` base to the generic `http-server.js` and renamed its class to `HTTPServer`
- Changed custom HTTP route handlers from Express request/response arguments to Hono contexts
- Updated rendering, redirects, and server-error helpers to return Hono responses
- Preserved the existing `ws`-based WebSocket server, session management, security controls, and message hooks on the underlying Node.js HTTP server

### Removed
- Removed the `express` and standalone `cors` dependencies

## [2.3.1] - 2026-08-24

### Security
- Migrated dependency management from npm to pnpm 11
- Added a strict 24-hour minimum release age for direct and transitive dependencies
- Configured dependency resolution to fail when registry publication times are unavailable or no eligible version satisfies the requested range
- Adopted pnpm's default protection against unapproved dependency installation scripts

### Changed
- Replaced `package-lock.json` with `pnpm-lock.yaml`
- Added `pnpm-workspace.yaml` for the project-level supply-chain policy
- Added `.nvmrc` to select the supported Node.js 24 LTS line
- Updated project setup and development documentation to use pnpm

## [2.3.0] - 2026-03-04

### Added
- New `@@REPEAT_` template tag in Tarazed for array-driven component repetition from JSON sources
- Support for selector-based row mapping in repeat tags (including virtual selectors `$index` and `$number`)
- Support for optional explicit data-source form inside repeat tags (`@@DATA_...`)

### Changed
- Template processing pipeline now resolves tags in order: `@@ELEM_` → `@@REPEAT_` → `@@DATA_` → `@@VAR_`
- HTML, CSS, and JS render paths now execute `replaceRepeatTags()` between element and data replacement

## [2.2.0] - 2026-03-02

### Added
- New overridable `applyGlobalReplacements({ content, type, routePath })` hook in `WebServer` for final, route-aware content replacement before responses are sent
- HTML, CSS, and JS render paths now call `applyGlobalReplacements()` after all template/data/variable replacements and minification (if enabled)

### Fixed
- `redirects()` now preserves the requested HTTP status code by using `res.redirect(statusCode, path)` (instead of defaulting to 302)

---

## [2.1.1] - 2026-03-02

### Fixed
- Hardened Tarazed tag replacement (`@@ELEM_`, `@@DATA_`, `@@VAR_`, `@@PARAM_`) by escaping dynamic regex tokens/prefixes and preserving literal `$` sequences in replacement values (including URL/query-string content)

---

## [2.1.0] - 2026-02-21

### Added
- New `@@DATA_` template tag support in Tarazed for loading values from JSON files in the active space
- Selector support with `#` syntax: `@@DATA_data/file.json#path.to.key`
- Root document support (no selector): `@@DATA_data/file.json`
- Query modifiers for data lookups: `ci`, `raw`, `default`, `behavior`
- Behavior modes for missing/invalid lookups: `strict`, `empty`, `null`, `default`, `pass`
- Dot and array selector path traversal (`a.b[0].c`)
- Per-render JSON file cache for repeated `@@DATA_` lookups in the same response

### Changed
- Template processing pipeline now resolves tags in order: `@@ELEM_` → `@@DATA_` → `@@VAR_`
- HTML, CSS, and JS render paths now execute `replaceDataTags()` before variable replacement

### Fixed
- Tarazed constructor now stores `readoutCallback` on the instance so template replacement errors can be logged reliably

---

## [2.0.0] - 2026-02-08

### Added
- WebSocket server support via `ws` package
- New `WSServer` class in `websocket-server.js` for real-time bidirectional communication
- Session management with automatic registration via `init` message
- Heartbeat/ping-pong for connection health monitoring
- Message queuing for temporarily disconnected clients
- Overridable `onWsMessage()` handler for custom message processing
- New environment variables: `ENABLE_WEBSOCKET`, `WEBSOCKET_PATH`, `WEBSOCKET_HEARTBEAT_MS`, `WEBSOCKET_SESSION_TTL_SECS`, `WEBSOCKET_ALLOWED_ORIGINS`
- New settings: `enableWebSocket`, `webSocketPath`, `webSocketHeartbeatMs`, `webSocketSessionTtlSecs`, `webSocketAllowedOrigins`

### Security
- Origin validation: Configurable allowed origins (reject-all, allow-all, same-origin, or whitelist)
- Session TTL cleanup: Expired disconnected sessions automatically removed (configurable, default 1 hour)
- Session ID validation: Regex pattern validation (3-64 chars, alphanumeric start, allows underscore/hyphen)
- Message size limits: 64KB max payload enforced at WebSocket and application level
- Queue size limits: Max 100 queued messages per session, FIFO eviction when exceeded
- Rate limiting: 30 messages per 10-second sliding window per session

### Changed
- `express-server.js` now creates HTTP server explicitly to support WebSocket attachment
- Graceful shutdown now includes HTTP server and WebSocket server cleanup

---

## [1.4.0] - 2026-01-14

### Added
- Data cache with hot-reload support via DATA.json (scoped to active space)
- Support for nested objects in DATA.json with automatic flattening to underscore-separated lowercase variables
- Environment-based configuration in DATA.json with default and NODE_ENV-specific overrides
- Atomic swap for data reload: keeps existing cache on parse errors (preserves website functionality)
- Debouncing for hot-reload: prevents multiple reloads during rapid edits (1s delay)
- Retry logic for mid-write scenarios: retries once after 500ms if file read fails (handles editor atomic saves)
- Graceful shutdown handlers for SIGTERM and SIGINT (proper resource cleanup on exit)

### Changed
- Disabled X-Powered-By header exposure

---

## [1.3.1] - 2026-01-05

### Fixed
- Normalize 'home' to '/'

---

## [1.3.0] - 2026-01-05

### Added
- Support method arguments in varDefinitions()
- New variable currentpath for @@VAR_CURRENTPATH

---

## [1.2.0] - 2025-12-08

### Changed
- Removed unused packages to reduce memory footprint: jasonwebtoken, jsdom & chokidar.
- Made a few small modifications to the files in the css/js directories.
- Incorporated /ARCHITECTURE.md v1 doc for AI agents.

---

## [1.1.0] - 2025-07-21

### Added
- Tarazed utility.

---

## [1.0.0] - 2025-01-01

### Added
- Initial release of Altair module.
