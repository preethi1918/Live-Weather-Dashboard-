/**
 * SkyCast Express Server & OpenWeather API Proxy
 *
 * Usage:
 *   npm start (or node server.js)
 *
 * Serves the SkyCast static frontend and provides `/api/health`, `/api/weather`,
 * `/api/forecast`, and `/api/air-quality` proxy endpoints so OPENWEATHER_API_KEY
 * stays protected in server environment variables.
 */

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import {
  apiNotFoundHandler,
  createCorsMiddleware,
  errorHandler,
  securityHeaders,
} from './backend/middleware/errorHandler.js';
import { createWeatherRouter } from './backend/routes/weatherRoutes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Load KEY=VALUE pairs from `.env` if present, without overriding existing env vars.
 */
export async function loadDotEnv(envPath = path.join(__dirname, '.env')) {
  try {
    const raw = await fs.readFile(envPath, 'utf8');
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
    // `.env` is optional for static/direct-key development mode
  }
}

/**
 * Block HTTP static access to server internals, dotfiles, and package metadata.
 */
function blockSensitiveStaticPaths(req, res, next) {
  let normalized;
  try {
    normalized = decodeURIComponent(req.path || '/').toLowerCase();
  } catch {
    res.status(400).type('text/plain').send('Bad Request');
    return;
  }

  const blockedPrefixes = ['/backend', '/node_modules', '/tests', '/.git', '/.env'];
  const blockedExact = new Set(['/server.js', '/package.json', '/package-lock.json', '/.gitignore']);

  if (
    blockedExact.has(normalized) ||
    blockedPrefixes.some((prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`))
  ) {
    res.status(403).type('text/plain').send('Forbidden');
    return;
  }

  next();
}

/**
 * Create the configured Express application.
 * @param {object} [options]
 * @returns {import('express').Express}
 */
export function createSkyCastAppServer(options = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(securityHeaders);

  app.use('/api', createCorsMiddleware(options.allowedOrigins));
  app.use('/api', createWeatherRouter(options));
  app.use('/api', apiNotFoundHandler);

  app.use(blockSensitiveStaticPaths);
  app.get('/js/config.local.js', async (_req, res) => {
    const localConfigPath = path.join(__dirname, 'js', 'config.local.js');
    try {
      const content = await fs.readFile(localConfigPath, 'utf8');
      res.status(200).type('application/javascript; charset=utf-8').send(content);
    } catch {
      res
        .status(200)
        .type('application/javascript; charset=utf-8')
        .send('/* Optional local dev config not present in production */\n');
    }
  });
  app.use('/css', express.static(path.join(__dirname, 'css')));
  app.use('/js', express.static(path.join(__dirname, 'js')));
  app.use('/assets', express.static(path.join(__dirname, 'assets')));
  app.get('/', (_req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
  });
  app.get('/index.html', (_req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
  });

  app.use((_req, res) => {
    res.status(404).type('text/plain').send('Not found');
  });

  app.use(errorHandler);
  return app;
}

/**
 * Create a Node HTTP server wrapping the SkyCast Express app.
 * @param {object} [options]
 * @returns {import('node:http').Server}
 */
export function createSkyCastServer(options = {}) {
  const app = createSkyCastAppServer(options);
  return http.createServer(app);
}

const defaultApp = createSkyCastAppServer();
export default defaultApp;

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await loadDotEnv();
  const port = Number(process.env.PORT) || 3000;
  const server = createSkyCastServer();
  server.listen(port, () => {
    console.log(`SkyCast Express server running at http://localhost:${port}`);
  });

  const shutdown = () => {
    server.close(() => {
      process.exit(0);
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
