import { createServer } from 'node:http';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { extname, resolve, sep } from 'node:path';
import { Readable } from 'node:stream';
import worker from '../src/worker.js';

const args = process.argv.slice(2);
const port = Number(args[args.indexOf('--port') + 1]) || 3000;
const host = args.includes('--host') ? args[args.indexOf('--host') + 1] : '0.0.0.0';
const documentRoot = resolve('public');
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
};

await mkdir('.preview', { recursive: true });
const database = new DatabaseSync('.preview/kitchen.sqlite');
database.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS local_migrations (name TEXT PRIMARY KEY)');
for (const name of (await readdir('migrations')).filter(name => name.endsWith('.sql')).sort()) {
  if (database.prepare('SELECT name FROM local_migrations WHERE name=?').get(name)) continue;
  const migration = await readFile('migrations/' + name, 'utf8');
  database.exec('BEGIN');
  try {
    database.exec(migration);
    database.prepare('INSERT INTO local_migrations VALUES (?)').run(name);
    database.exec('COMMIT');
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}

function prepare(sql, values = []) {
  const statement = database.prepare(sql);
  return {
    bind(...parameters) { return prepare(sql, parameters); },
    all() { return { success: true, results: statement.all(...values) }; },
    first(column) {
      const row = statement.get(...values);
      return row ? column ? row[column] : row : null;
    },
    run() {
      const result = statement.run(...values);
      return { success: true, meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } };
    },
  };
}

const env = {
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
  ADMIN_AUTH_SECRET: process.env.ADMIN_AUTH_SECRET,
  PREVIEW_ORDERS: process.env.PREVIEW_ORDERS || 'true',
  DB: {
    prepare,
    batch(statements) {
      database.exec('BEGIN');
      try {
        const results = statements.map(statement => statement.all());
        database.exec('COMMIT');
        return results;
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    },
  },
  ASSETS: {
    async fetch(request) {
      const path = resolve(documentRoot, '.' + new URL(request.url).pathname);
      if (!path.startsWith(documentRoot + sep)) return new Response('Not found', { status: 404 });
      try {
        return new Response(request.method === 'HEAD' ? null : await readFile(path), {
          headers: { 'content-type': contentTypes[extname(path)] || 'application/octet-stream' },
        });
      } catch (error) {
        if (error.code === 'ENOENT' || error.code === 'EISDIR') return new Response('Not found', { status: 404 });
        throw error;
      }
    },
  },
};

createServer(async (incoming, outgoing) => {
  try {
    const origin = (incoming.headers['x-forwarded-proto'] === 'https' ? 'https://' : 'http://') + incoming.headers.host;
    const request = new Request(new URL(incoming.url, origin), {
      method: incoming.method,
      headers: incoming.headers,
      ...(['GET', 'HEAD'].includes(incoming.method) ? {} : { body: Readable.toWeb(incoming), duplex: 'half' }),
    });
    const pending = [];
    const response = await worker.fetch(request, env, { waitUntil: task => pending.push(task) });
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) {
      Readable.fromWeb(response.body).pipe(outgoing);
    } else {
      outgoing.end();
    }
    const completed = await Promise.allSettled(pending);
    for (const result of completed) {
      if (result.status === 'rejected') console.error(result.reason);
    }
  } catch (error) {
    console.error(error);
    if (!outgoing.headersSent) outgoing.writeHead(500);
    outgoing.end('Internal server error');
  }
}).listen(port, host, () => console.log('HomeFlavor is listening on ' + host + ':' + port));
