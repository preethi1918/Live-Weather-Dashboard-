import test from 'node:test';
import assert from 'node:assert/strict';

import { createSkyCastServer } from '../server.js';
import { parseCityQuery, parseCoordinates } from '../backend/middleware/validateQuery.js';
import { buildUpstreamUrl, isApiKeyConfigured } from '../backend/services/weatherService.js';

async function withTestServer(options, fn) {
  const server = createSkyCastServer(options);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('backend middleware validators enforce city and coordinate constraints', () => {
  assert.equal(parseCityQuery('').valid, false);
  assert.equal(parseCityQuery('1234').valid, false);
  assert.deepEqual(parseCityQuery('  London, GB '), { valid: true, city: 'London, GB' });

  assert.equal(parseCoordinates('91', '80').valid, false);
  assert.equal(parseCoordinates('13', '-181').valid, false);
  assert.equal(parseCoordinates('abc', '80').valid, false);
  assert.deepEqual(parseCoordinates('13.08', '80.27'), {
    valid: true,
    lat: 13.08,
    lon: 80.27,
  });

  assert.equal(isApiKeyConfigured(''), false);
  assert.equal(isApiKeyConfigured('your_api_key_here'), false);
  assert.equal(isApiKeyConfigured('real_key_123456'), true);

  const built = buildUpstreamUrl('weather', { type: 'city', q: 'Chennai' }, 'secret-key');
  assert.match(built, /q=Chennai/);
  assert.match(built, /appid=secret-key/);
});

test('Express proxy /api/health reports configuration state without exposing keys', async () => {
  await withTestServer({ getApiKey: () => 'your_openweather_api_key_here' }, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true, proxyConfigured: false });
  });

  await withTestServer({ getApiKey: () => 'valid-secret-key' }, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true, proxyConfigured: true });
  });
});

test('Express proxy validates parameters and proxies weather, forecast, and air-quality', async () => {
  const seenUrls = [];
  const fakeFetch = async (url) => {
    seenUrls.push(String(url));
    if (String(url).includes('/weather')) {
      return new Response(JSON.stringify({ name: 'Chennai', main: { temp: 31 } }), { status: 200 });
    }
    if (String(url).includes('/forecast')) {
      return new Response(JSON.stringify({ city: { name: 'Tokyo' }, list: [] }), { status: 200 });
    }
    return new Response(JSON.stringify({ list: [{ main: { aqi: 1 } }] }), { status: 200 });
  };

  await withTestServer(
    { getApiKey: () => 'server-only-key', fetchImpl: fakeFetch },
    async (baseUrl) => {
      // Missing params -> 400
      const missingRes = await fetch(`${baseUrl}/api/weather`);
      assert.equal(missingRes.status, 400);

      // Invalid city -> 400
      const badCityRes = await fetch(`${baseUrl}/api/weather?q=12345`);
      assert.equal(badCityRes.status, 400);

      // Out-of-bounds coords -> 400
      const badCoordRes = await fetch(`${baseUrl}/api/air-quality?lat=120&lon=80`);
      assert.equal(badCoordRes.status, 400);

      // Valid city weather
      const weatherRes = await fetch(`${baseUrl}/api/weather?q=Chennai`);
      assert.equal(weatherRes.status, 200);
      const weatherJson = await weatherRes.json();
      assert.equal(weatherJson.name, 'Chennai');

      // Valid forecast
      const forecastRes = await fetch(`${baseUrl}/api/forecast?q=Tokyo`);
      assert.equal(forecastRes.status, 200);

      // Valid air quality
      const aqiRes = await fetch(`${baseUrl}/api/air-quality?lat=13.08&lon=80.27`);
      assert.equal(aqiRes.status, 200);
      assert.equal((await aqiRes.json()).list[0].main.aqi, 1);

      // Unknown API endpoint -> 404 JSON
      const unknownApi = await fetch(`${baseUrl}/api/nonexistent`);
      assert.equal(unknownApi.status, 404);
      assert.equal((await unknownApi.json()).cod, 404);
    }
  );

  assert.equal(seenUrls.length, 3);
  assert.ok(seenUrls.every((u) => u.includes('appid=server-only-key')));
});

test('Express proxy handles missing server API key, upstream errors, and timeouts safely', async () => {
  await withTestServer({ getApiKey: () => '' }, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/weather?q=Chennai`);
    assert.equal(res.status, 500);
    const body = await res.json();
    assert.equal(body.cod, 500);
  });

  await withTestServer(
    {
      getApiKey: () => 'server-only-key',
      fetchImpl: async () => {
        const err = new Error('aborted');
        err.name = 'AbortError';
        throw err;
      },
    },
    async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/weather?q=Chennai`);
      assert.equal(res.status, 504);
      const body = await res.json();
      assert.equal(body.cod, 504);
    }
  );
});

test('Express static server serves frontend files and blocks sensitive backend files', async () => {
  await withTestServer({ getApiKey: () => '' }, async (baseUrl) => {
    const home = await fetch(`${baseUrl}/`);
    assert.equal(home.status, 200);
    assert.match(await home.text(), /SkyCast/);

    const css = await fetch(`${baseUrl}/css/styles.css`);
    assert.equal(css.status, 200);

    for (const sensitivePath of ['/server.js', '/package.json', '/.env', '/backend/routes/weatherRoutes.js']) {
      const blocked = await fetch(`${baseUrl}${sensitivePath}`);
      assert.equal(blocked.status, 403, `Expected ${sensitivePath} to be blocked with 403`);
    }

    const malformedUri = await fetch(`${baseUrl}/%E0%A4%A`);
    assert.equal(malformedUri.status, 400);

    const localCfg = await fetch(`${baseUrl}/js/config.local.js`);
    assert.equal(localCfg.status, 200);
    assert.match(localCfg.headers.get('content-type') || '', /application\/javascript/);
  });
});

test('Express CORS middleware allows configured origins and handles OPTIONS preflight', async () => {
  await withTestServer(
    {
      getApiKey: () => 'server-only-key',
      allowedOrigins: 'https://preethi1918.github.io, https://skycast.vercel.app',
    },
    async (baseUrl) => {
      const allowedRes = await fetch(`${baseUrl}/api/health`, {
        headers: { Origin: 'https://preethi1918.github.io' },
      });
      assert.equal(allowedRes.status, 200);
      assert.equal(
        allowedRes.headers.get('access-control-allow-origin'),
        'https://preethi1918.github.io'
      );

      const disallowedRes = await fetch(`${baseUrl}/api/health`, {
        headers: { Origin: 'https://evil.example' },
      });
      assert.equal(disallowedRes.status, 200);
      assert.equal(disallowedRes.headers.get('access-control-allow-origin'), null);

      const preflightRes = await fetch(`${baseUrl}/api/weather`, {
        method: 'OPTIONS',
        headers: { Origin: 'https://skycast.vercel.app' },
      });
      assert.equal(preflightRes.status, 204);
      assert.equal(
        preflightRes.headers.get('access-control-allow-origin'),
        'https://skycast.vercel.app'
      );
    }
  );
});
