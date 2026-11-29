import assert from 'node:assert/strict';
import test from 'node:test';

import WebServer from './altair.js';
import { createExtensionTestServer } from './test/helpers.js';

test('custom routes ending in .js or .css are reachable', async () => {
  class App extends WebServer {
    additionalRoutes() {
      this.app.get('/api/config.js', (context) => context.body('window.config = {};', 200, { 'Content-Type': 'application/javascript' }));
      this.app.get('/theme/custom.css', (context) => context.body('body{}', 200, { 'Content-Type': 'text/css' }));
    }
  }
  const { request, cleanup } = await createExtensionTestServer({ App, files: { 'js/site.js': 'const site = 1;' } });
  try {
    const config = await request('/api/config.js');
    assert.equal(config.status, 200);
    assert.equal(await config.text(), 'window.config = {};');
    assert.equal(await (await request('/theme/custom.css')).text(), 'body{}');
    // Files in the space are still served by the asset route
    assert.equal(await (await request('/js/site.js')).text(), 'const site = 1;');
  } finally {
    await cleanup();
  }
});

test('trailing slashes and /home redirect to one canonical URL', async () => {
  const { request, cleanup } = await createExtensionTestServer({
    pages: {
      'home.html': '<p>home @@VAR_currentpath</p>',
      'about.html': '<p>about @@VAR_currentpath</p>'
    },
    settings: { enableRouteCache: true }
  });
  try {
    const cases = [['/about/', '/about'], ['/about//', '/about'], ['/about/?ref=nav', '/about?ref=nav'], ['/home', '/'], ['/home/', '/']];
    for (const [from, to] of cases) {
      const response = await request(from);
      assert.equal(response.status, 301, from);
      assert.equal(response.headers.get('location'), to, from);
    }
    assert.equal(await (await request('/about')).text(), '<p>about /about</p>');
    assert.equal(await (await request('/')).text(), '<p>home /</p>');
  } finally {
    await cleanup();
  }
});

test('repeated slashes collapse, so a redirect never leaves the site', async () => {
  const { request, cleanup } = await createExtensionTestServer({ pages: { 'home.html': '<p>home</p>', 'about.html': '<p>about</p>' } });
  try {
    // "//evil.com" in a Location header is protocol-relative: browsers would go to evil.com
    const cases = [['//evil.com/', '/evil.com'], ['//evil.com', '/evil.com'], ['/\\evil.com/', '/evil.com'], ['///evil.com//?a=1', '/evil.com?a=1'], ['//about', '/about'], ['/about//x/', '/about/x']];
    for (const [from, to] of cases) {
      const response = await request(from, { redirect: 'manual' });
      assert.equal(response.status, 301, from);
      assert.equal(response.headers.get('location'), to, from);
    }
  } finally {
    await cleanup();
  }
});

test('hidden files in the public folder are not served, except under .well-known', async () => {
  const files = {
    'public/ok.txt': 'ok',
    'public/.env': 'SECRET=1',
    'public/.git/config': '[core]',
    'public/assets/.DS_Store': 'x',
    'public/.well-known/security.txt': 'Contact: mailto:security@example.com',
    'public/.well-known/.hidden': 'x'
  };
  const { request, cleanup } = await createExtensionTestServer({ files });
  try {
    assert.equal(await (await request('/ok.txt')).text(), 'ok');
    assert.equal((await request('/.well-known/security.txt')).status, 200);
    for (const url of ['/.env', '/%2eenv', '/%2Eenv', '/.git/config', '/assets/.DS_Store', '/assets/%2eDS_Store', '/.well-known/.hidden']) {
      const response = await request(url);
      assert.equal(response.status, 404, url);
      assert.doesNotMatch(await response.text(), /SECRET|\[core\]/, url);
    }
  } finally {
    await cleanup();
  }
});
