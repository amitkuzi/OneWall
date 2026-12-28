// Opens index.html in Chromium with its CDN libraries served from disk, so
// the photo dialog can be tested without a network.
//   APP_DEPS = a node_modules folder with three@0.160.0, lil-gui@0.19.2,
//              three-bvh-csg@0.0.17, three-mesh-bvh@0.7.8, manifold-3d@3.5.4
//   Playwright must be resolvable (NODE_PATH or a local install).
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2' };

export async function startApp({ deps = process.env.APP_DEPS, viewport = { width: 1280, height: 900 }, delayManifold = null } = {}) {
  if (!deps) throw new Error('APP_DEPS is not set');
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    try {
      if (path.startsWith('/deps/manifold-3d') && delayManifold) await delayManifold;
      let body = await readFile(path.startsWith('/deps/') ? join(deps, path.slice(6)) : join(root, path === '/' ? 'index.html' : path));
      if (path === '/' || path === '/index.html')
        body = body.toString()
          .replace(/<script type="importmap">[\s\S]*?<\/script>/, `<script type="importmap">${JSON.stringify({ imports: {
            three: '/deps/three/build/three.module.js', 'three/addons/': '/deps/three/examples/jsm/', 'three/examples/jsm/': '/deps/three/examples/jsm/',
            'lil-gui': '/deps/lil-gui/dist/lil-gui.esm.js', 'three-bvh-csg': '/deps/three-bvh-csg/src/index.js', 'three-mesh-bvh': '/deps/three-mesh-bvh/src/index.js' } })}</script>`)
          .replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/manifold-3d@3\.5\.4\//g, '/deps/manifold-3d/');
      res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'text/html' }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  await context.addInitScript(() => { try { localStorage.setItem('ow_consent', 'denied'); } catch { /* not needed */ } });
  // everything off this origin is refused and recorded
  const requests = [];
  await context.route(u => !u.href.startsWith(origin) && !/^(data|blob):/.test(u.href), r => r.abort());
  const page = await context.newPage();
  page.on('request', r => requests.push({ url: r.url(), method: r.method(), body: r.postData() }));
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const open = async tab => { await page.goto(`${origin}/#${tab}`); await page.waitForFunction(() => document.getElementById('stats').textContent.includes('rebuild='), null, { timeout: 30000 }); };
  return { page, origin, requests, errors, open, close: async () => { await browser.close(); server.close(); } };
}
