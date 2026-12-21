import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const staticDir = path.join(__dirname, 'sky-atmos-engine');

const TEXT_TYPES = {
  '.html': 'text/html; charset=UTF-8',
  '.js': 'application/javascript; charset=UTF-8',
  '.mjs': 'application/javascript; charset=UTF-8',
  '.css': 'text/css; charset=UTF-8',
};
const gzipCache = new Map();

app.use((req, res, next) => {
  if (req.method !== 'GET') return next();
  const ext = path.extname(req.path).toLowerCase();
  const contentType = TEXT_TYPES[ext];
  if (!contentType) return next();
  const accept = req.headers['accept-encoding'] || '';
  if (!/\bgzip\b/i.test(accept)) return next();

  const relPath = req.path === '/' ? 'index.html' : req.path.replace(/^\/+/, '');
  const resolved = path.resolve(staticDir, relPath);
  if (!resolved.startsWith(staticDir + path.sep) && resolved !== path.join(staticDir, 'index.html')) {
    return next();
  }

  let candidate = resolved;
  let stat;
  try {
    stat = fs.statSync(candidate);
    if (stat.isDirectory()) {
      candidate = path.join(candidate, 'index.html');
      stat = fs.statSync(candidate);
    }
  } catch {
    return next();
  }
  if (!stat.isFile() || stat.size < 1024) return next();

  const cached = gzipCache.get(candidate);
  let buf;
  if (cached && cached.mtimeMs === stat.mtimeMs) {
    buf = cached.buf;
  } else {
    buf = zlib.gzipSync(fs.readFileSync(candidate), { level: 6 });
    gzipCache.set(candidate, { mtimeMs: stat.mtimeMs, buf });
  }
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Encoding', 'gzip');
  res.setHeader('Vary', 'Accept-Encoding');
  res.setHeader('Cache-Control', 'no-cache, must-revalidate');
  res.setHeader('Content-Length', buf.length);
  res.end(buf);
});

app.use(
  express.static(staticDir, {
    setHeaders(res, filePath) {
      if (filePath.endsWith('.glb')) {
        res.setHeader('Content-Type', 'model/gltf-binary');
        res.setHeader('Cache-Control', 'public, max-age=86400');
      } else if (/\.(gltf|jpg|jpeg|png|webp|svg|woff2?)$/i.test(filePath)) {
        res.setHeader('Cache-Control', 'public, max-age=86400');
      } else if (/\.(html|js|mjs|css)$/i.test(filePath)) {
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      }
    },
  })
);

app.use((req, res) => {
  if (
    req.path.startsWith('/assets/') ||
    /\.(js|mjs|css|glb|gltf|jpg|jpeg|png|webp|svg|ico|woff2?|wasm|json|map|html)$/i.test(req.path)
  ) {
    res.status(404).send('Not found');
    return;
  }
  res.sendFile(path.join(staticDir, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Sky Atmos Engine listening on http://${HOST}:${PORT}`);
});
