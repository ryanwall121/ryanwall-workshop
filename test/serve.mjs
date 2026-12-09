// Tiny static server for tests: serves one site's public/ folder the way Cloudflare does.
// A folder path like /toolkit/ serves toolkit/index.html. Used by the accessibility scan and Lighthouse.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';

export const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2', '.txt': 'text/plain', '.xml': 'application/xml',
};

export function serve(dir) {
  return new Promise((resolve) => {
    const server = createServer(async (req, res) => {
      let path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (path.endsWith('/')) path += 'index.html';
      try {
        const body = await readFile(join(dir, path));
        res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' });
        res.end(body);
      } catch {
        res.writeHead(404, { 'content-type': 'text/html' });
        res.end(await readFile(join(dir, '404.html')).catch(() => 'Not found'));
      }
    }).listen(0, () => resolve({ server, base: `http://localhost:${server.address().port}` }));
  });
}
