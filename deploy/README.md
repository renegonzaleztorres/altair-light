# Deploy

The project's deploy script, and information for it kept with the code it
describes. The information files each answer one question and are plain text,
so a script can read them straight from git without a parser. Nothing here is
loaded by the server, so changing a file in this folder never needs a restart.

| File | What it's for |
| --- | --- |
| [`deploy.js`](deploy.js) | `pnpm site:deploy`: this project's deploy, a placeholder to replace |
| [`restart-paths`](restart-paths) | Does this deploy need a server restart? |

## `deploy.js`

A placeholder for the project's own deploy, run as `pnpm site:deploy` (not
`pnpm deploy`, which is a built-in pnpm command). Until it's replaced it exits
with an error and changes nothing. Altair-Light fixes only how it is started;
what it does, which arguments and environment variables it takes, and where
it may run belong to the project. Replace it with your deploy steps, or have it
call the tool you use. Arguments after the script name reach it unchanged
(`pnpm site:deploy staging` passes `staging`).

The file is committed, so every checkout has it, production included.

`pnpm test` doesn't run tests in this folder; put any tests for your deploy
script under `tests/`.

## `restart-paths`

Lists the paths whose changes need a server restart: the framework, the
application, extensions, config, dependencies and the Node.js version. Every
other change needs none:

- Pages, DATA, CSS, JavaScript and media under `spaces/` are picked up by the
  running server (see "Mutable Kinetic Release" in
  [`ARCHITECTURE.md`](../ARCHITECTURE.md#mutable-kinetic-release)).
- Docs, Markdown files, tests, `deploy/` and the media publication manifest
  (`spaces/*/.altair/media-publication.json`) don't affect the server.

Each line is a [git pathspec](https://git-scm.com/docs/gitglossary#Documentation/gitglossary.txt-aiddefpathspecapathspec).
Blank lines and lines starting with `#` are skipped. A folder ends with `/`,
except when its name contains `*`: then end it with `/*`, because git matches
such a line against whole file paths (`extensions/*/starter/*`, not
`extensions/*/starter/`). `*` also matches across folders, so `*.md` covers
`altair/README.md`. A line starting with `:!` excludes matching paths, even
inside a listed folder.

### Checking a deploy

Compare the commit that is running (`OLD`) with the one being deployed
(`NEW`), using the list as it stands in `NEW`:

```bash
set -f  # the patterns are for git, not the shell
paths=$(git show "$NEW:deploy/restart-paths" | grep -Ev '^[[:space:]]*(#|$)')
if git diff --quiet "$OLD" "$NEW" -- $paths; then
  echo "no restart needed"
else
  echo "restart"
fi
```

`git diff --quiet` exits with status 1 when any change matches. If the file is
missing or empty, `paths` is empty and every change counts, so the check fails
safe: it restarts.

### What it doesn't cover

- **Installing dependencies.** Run `pnpm install --frozen-lockfile` on every
  deploy, before this check; it finishes almost at once when nothing changed.
  On production add `--prod`, which leaves out (and removes) the
  `devDependencies`: the server doesn't need them, since the built Tailwind
  stylesheet is committed. Leave it off where `pnpm css:build`,
  `pnpm css:check` or `pnpm test` run, since those need Tailwind.
  A `pnpm-lock.yaml` change also needs a restart. A `pnpm-workspace.yaml`
  change needs only the install: pnpm reads that file, the server doesn't.
- **Environment variables.** They change outside git, so give the deploy
  script a way to force a restart (such as a `--restart` option) for `.env`
  or service-file changes.
- **Refreshing content after a directory switch.** Changes under `spaces/`
  are picked up by the watchers. A deploy that switches directories, or runs
  with `ROUTE_CACHE_WATCH=false`, sends `SIGHUP` instead (see
  [`altair/README.md`](../altair/README.md)).

### Adding a path

When the project adds code the server loads from a new place (a `lib/` folder,
a root module), add it here. `pnpm test` fails until it is listed: the test in
[`tests/deploy.test.js`](../tests/deploy.test.js) checks that every
JavaScript and JSON file outside `spaces/`, `tests/`, `docs/` and `deploy/` is
covered.
