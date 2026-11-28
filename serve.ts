// A tiny static file server for game/ so the entry can be played with no build step:
//
//   node serve.ts            # http://localhost:8080
//   node serve.ts --port 3000
//
// Node 22+, standard library only. It serves files under game/ and nothing else: paths are resolved
// and checked against the game root, so a request can never climb out of it. Plain static files with
// the MIME types a browser game needs, no caching (a reload always shows the current code).
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const gameRoot = resolve(fileURLToPath(new URL('./game', import.meta.url)));

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
};

/** Reads --port <n>, else 8080; a value that is not a usable port falls back to 8080. */
function portFromArgv(argv: string[]): number {
  const at = argv.indexOf('--port');
  const asked = at === -1 ? Number.NaN : Number(argv[at + 1]);
  return Number.isInteger(asked) && asked > 0 && asked < 65536 ? asked : 8080;
}

/** The file a URL path names under game/, or null when it names none (outside the root, or not a file). */
function fileFor(pathname: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const relative = decoded.endsWith('/') ? `${decoded}index.html` : decoded;
  const file = resolve(join(gameRoot, normalize(relative)));
  if (file !== gameRoot && !file.startsWith(gameRoot + sep)) return null;
  try {
    return statSync(file).isFile() ? file : null;
  } catch {
    return null;
  }
}

createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  const file = fileFor(url.pathname);
  if (file === null) {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('not found');
    return;
  }
  const { size } = statSync(file);
  response.writeHead(200, {
    'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'content-length': size,
    'cache-control': 'no-store',
  });
  if (request.method === 'HEAD') {
    response.end();
    return;
  }
  createReadStream(file).pipe(response);
}).listen(portFromArgv(process.argv.slice(2)), '127.0.0.1');
console.log(`game/ is served on http://localhost:${portFromArgv(process.argv.slice(2))}`);
