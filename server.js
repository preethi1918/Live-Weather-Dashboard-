/**
 * SkyCast Local Static Server & Optional Production-Style API Proxy
 *
 * Usage:
 *   node server.js
 *
 * Serves the static SkyCast frontend over HTTP (required for ES6 modules)
 * and provides optional `/api/weather` and `/api/forecast` proxy endpoints
 * that keep OPENWEATHER_API_KEY server-side via environment variables.
 */

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OPENWEATHER_BASE = 'https://api.openweathermap.org/data/2.5';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

/**
 * Load simple KEY=VALUE pairs from `.env` if present, without overriding existing env vars.
 */
async function loadDotEnv() {
  try {
    const raw = await fs.readFile(path.join(__dirname, '.env'), 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, '');
      if (key && !(key in process.env)) {
        process.env[key] = val;
      }
    }
  } catch {
    // `.env` is optional
  }
}

/**
 * Forward `/api/weather` or `/api/forecast` to OpenWeather using server-side API key.
 */
async function handleApiProxy(reqUrl, res) {
  const apiKey = (process.env.OPENWEATHER_API_KEY || '').trim();
  if (!apiKey || apiKey === 'your_openweather_api_key_here') {
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({
        cod: 500,
        message: 'Server OPENWEATHER_API_KEY environment variable is not configured.',
      })
    );
    return;
  }

  const endpoint = reqUrl.pathname === '/api/weather' ? 'weather' : 'forecast';
  const upstreamParams = new URLSearchParams();

  const city = reqUrl.searchParams.get('q');
  const lat = reqUrl.searchParams.get('lat');
  const lon = reqUrl.searchParams.get('lon');

  if (city) {
    upstreamParams.set('q', city);
  } else if (lat && lon) {
    upstreamParams.set('lat', lat);
    upstreamParams.set('lon', lon);
  } else {
    res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ cod: 400, message: 'Provide either ?q=CITY or ?lat=...&lon=...' }));
    return;
  }

  upstreamParams.set('appid', apiKey);
  upstreamParams.set('units', 'metric');

  try {
    const upstreamRes = await fetch(`${OPENWEATHER_BASE}/${endpoint}?${upstreamParams.toString()}`);
    const body = await upstreamRes.text();
    res.writeHead(upstreamRes.status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(body);
  } catch (error) {
    res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ cod: 502, message: `Upstream OpenWeather request failed: ${error.message}` }));
  }
}

/**
 * Serve static project files safely from workspace root.
 */
async function handleStaticFile(pathname, res) {
  const safePath = pathname === '/' ? '/index.html' : pathname;
  const resolved = path.resolve(__dirname, `.${safePath}`);

  if (!resolved.startsWith(__dirname)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  try {
    const stat = await fs.stat(resolved);
    if (stat.isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    const ext = path.extname(resolved).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const content = await fs.readFile(resolved);
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
}

export function createSkyCastServer() {
  return http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    if (reqUrl.pathname === '/api/weather' || reqUrl.pathname === '/api/forecast') {
      await handleApiProxy(reqUrl, res);
      return;
    }
    await handleStaticFile(reqUrl.pathname, res);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await loadDotEnv();
  const port = Number(process.env.PORT) || 3000;
  const server = createSkyCastServer();
  server.listen(port, () => {
    console.log(`SkyCast server running at http://localhost:${port}`);
  });
}
