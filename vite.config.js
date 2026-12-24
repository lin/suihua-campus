import { defineConfig } from 'vite';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MEMORIES_DIR = path.resolve(__dirname, 'public/memories');
const MEMORIES_FILE = path.join(MEMORIES_DIR, 'memories.json');
const MAX_BODY_BYTES = 25 * 1024 * 1024; // 25 MB per request

function isLocalRequest(req) {
  const addr = req.socket?.remoteAddress || '';
  return (
    addr === '127.0.0.1' ||
    addr === '::1' ||
    addr === '::ffff:127.0.0.1'
  );
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

function memoryStudioPlugin() {
  return {
    name: 'campus-memory-studio-api',
    apply: 'serve', // Dev server only — never included in production builds
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/__memory_api/')) return next();

        if (!isLocalRequest(req)) {
          sendJson(res, 403, { ok: false, error: 'Only localhost can edit memory points' });
          return;
        }

        const route = req.url.split('?')[0];

        if (req.method === 'GET' && route === '/__memory_api/ping') {
          sendJson(res, 200, { ok: true, local: true });
          return;
        }

        if (req.method === 'POST' && route === '/__memory_api/upload') {
          try {
            const body = await readJsonBody(req);
            const dataUrl = String(body.dataUrl || '');
            const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp|gif);base64,(.+)$/i);
            if (!match) {
              sendJson(res, 400, { ok: false, error: 'Unsupported image format' });
              return;
            }
            const extMap = { jpeg: 'jpg', jpg: 'jpg', png: 'png', webp: 'webp', gif: 'gif' };
            const ext = extMap[match[1].toLowerCase()] || 'jpg';
            const rawBase = String(body.filename || 'photo')
              .replace(/\.[^.]+$/, '')
              .replace(/[^a-zA-Z0-9_-]+/g, '-')
              .replace(/^-+|-+$/g, '')
              .slice(0, 36) || 'photo';
            const stamp = Date.now().toString(36);
            const rand = Math.random().toString(36).slice(2, 6);
            const finalName = `${rawBase}-${stamp}-${rand}.${ext}`;
            await fs.mkdir(MEMORIES_DIR, { recursive: true });
            const buffer = Buffer.from(match[2], 'base64');
            await fs.writeFile(path.join(MEMORIES_DIR, finalName), buffer);
            sendJson(res, 200, { ok: true, src: `/memories/${finalName}` });
          } catch (err) {
            sendJson(res, 500, { ok: false, error: err.message });
          }
          return;
        }

        if (req.method === 'POST' && route === '/__memory_api/save') {
          try {
            const body = await readJsonBody(req);
            if (!Array.isArray(body.memories)) {
              sendJson(res, 400, { ok: false, error: 'memories must be an array' });
              return;
            }
            const cleaned = body.memories.map((item) => {
              const entry = {
                id: String(item.id || `mem-${Date.now().toString(36)}`),
                title: String(item.title || '未命名记忆点').trim(),
                subtitle: String(item.subtitle || '').trim(),
                category: String(item.category || '校园记忆').trim(),
                description: String(item.description || '').trim(),
                pos: Array.isArray(item.pos) && item.pos.length === 3
                  ? item.pos.map((n) => Number(Number(n).toFixed(2)))
                  : [0, 0, 0],
                photos: Array.isArray(item.photos)
                  ? item.photos
                      .filter((p) => p && typeof p.src === 'string' && p.src.trim())
                      .map((p) => ({
                        src: p.src.trim(),
                        caption: String(p.caption || '').trim(),
                      }))
                  : [],
              };
              if (
                item.view &&
                Array.isArray(item.view.eye) &&
                item.view.eye.length === 3 &&
                Array.isArray(item.view.target) &&
                item.view.target.length === 3
              ) {
                entry.view = {
                  eye: item.view.eye.map((n) => Number(Number(n).toFixed(2))),
                  target: item.view.target.map((n) => Number(Number(n).toFixed(2))),
                  fov: Number(Number(item.view.fov || 45).toFixed(1)),
                  period: Number.isInteger(item.view.period) ? item.view.period : 0,
                };
              }
              return entry;
            });
            await fs.mkdir(MEMORIES_DIR, { recursive: true });
            const tmpFile = `${MEMORIES_FILE}.tmp`;
            await fs.writeFile(tmpFile, JSON.stringify(cleaned, null, 2) + '\n', 'utf8');
            await fs.rename(tmpFile, MEMORIES_FILE);
            sendJson(res, 200, { ok: true, count: cleaned.length });
          } catch (err) {
            sendJson(res, 500, { ok: false, error: err.message });
          }
          return;
        }

        sendJson(res, 404, { ok: false, error: 'Not found' });
      });
    },
  };
}

const hasParentReferences =
  !process.env.GITHUB_ACTIONS &&
  fsSync.existsSync(path.resolve(__dirname, '../references/satelite-2010.png'));

export default defineConfig({
  base: './',
  plugins: [memoryStudioPlugin()],
  build: {
    rollupOptions: {
      input: hasParentReferences
        ? { walk: 'index.html', map: 'map.html' }
        : { walk: 'index.html' },
    },
  },
});
