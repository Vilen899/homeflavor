import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { STARTER_MENU } from '../src/homeflavor-menu.js';

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

async function collectAssets(directory, prefix = '') {
  const assets = {};
  for (const entry of (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const source = join(directory, entry.name);
    const url = prefix + '/' + entry.name;
    if (entry.isDirectory()) {
      Object.assign(assets, await collectAssets(source, url));
    } else if (Object.hasOwn(contentTypes, extname(entry.name))) {
      assets[url] = [contentTypes[extname(entry.name)], (await readFile(source)).toString('base64')];
    }
  }
  return assets;
}

function versionPageAssets(assets, page) {
  const [type, encoded] = assets[page];
  const html = Buffer.from(encoded, 'base64').toString('utf8');
  const versioned = html.replace(/\b(src|href)=(["'])(\/[\w/.-]+\.(?:js|css))\2/g, (_attribute, name, quote, path) => {
    if (!Object.hasOwn(assets, path)) throw new Error('Missing page asset: ' + path);
    const hash = createHash('sha256').update(assets[path][1], 'base64').digest('hex').slice(0, 12);
    return name + '=' + quote + path + '?v=' + hash + quote;
  });
  assets[page] = [type, Buffer.from(versioned).toString('base64')];
}

const assets = await collectAssets('public');
const pages = ['/index.html', '/catering.html', '/about.html', '/delivery.html', '/admin.html'];
for (const path of [...pages, '/assets/homeflavor-logo.png', '/assets/homeflavor-mark.png']) {
  if (!assets[path]) throw new Error('Missing asset: ' + path);
}
for (const page of pages) versionPageAssets(assets, page);

await rm('dist', { recursive: true, force: true });
await mkdir('dist/server', { recursive: true });
await mkdir('dist/.openai', { recursive: true });
await cp('.openai/hosting.json', 'dist/.openai/hosting.json');
await cp('migrations', 'dist/drizzle', { recursive: true });

const worker = await readFile('src/worker.js', 'utf8');
const workerWithMenu = worker.replace(/^import \{ STARTER_MENU \} from '\.\/homeflavor-menu\.js'$/m,
  () => 'const STARTER_MENU = ' + JSON.stringify(STARTER_MENU));
if (workerWithMenu === worker) throw new Error('Could not locate the starter menu import');
const entry = workerWithMenu.replace(/export default (?=\{|\w)/, 'const application = ');
if (entry === workerWithMenu) throw new Error('Could not locate the worker export');

const bundle = entry + '\nconst assets = ' + JSON.stringify(assets) + `;
const embeddedAssets = {
  fetch(request) {
    const { pathname } = new URL(request.url);
    const asset = Object.hasOwn(assets, pathname) ? assets[pathname] : null;
    if (!asset) return new Response('Not found', { status: 404 });
    const [type, encoded] = asset;
    const bytes = request.method === 'HEAD' ? null : Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
    return new Response(bytes, {
      headers: {
        'content-type': type,
        'cache-control': type.startsWith('text/html') ? 'no-cache' : 'public, max-age=3600',
        'x-content-type-options': 'nosniff',
      },
    });
  },
};
export default {
  scheduled(event, env, context) {
    return application.scheduled(event, env, context);
  },
  fetch(request, env, context) {
    return application.fetch(request, { ...env, ASSETS: embeddedAssets }, context);
  },
};
`;
await writeFile('dist/server/index.js', bundle);
console.log('Built server with ' + Object.keys(assets).length + ' embedded assets');
