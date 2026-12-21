import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const staticDir = path.join(__dirname, 'sky-atmos-engine');

app.use(
  express.static(staticDir, {
    setHeaders(res, filePath) {
      if (filePath.endsWith('.glb')) {
        res.setHeader('Content-Type', 'model/gltf-binary');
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
