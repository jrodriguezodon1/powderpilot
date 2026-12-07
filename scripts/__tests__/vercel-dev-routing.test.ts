import { describe, expect, it } from 'bun:test';
import { get } from 'node:http';

const base = process.env.VERCEL_TEST_BASE_URL;
const integration = base ? it : it.skip;

async function request(path: string, accept = '*/*') {
  return new Promise<{ status: number; contentType: string; body: string }>((resolve, reject) => {
    get(`${base}${path}`, { headers: { accept } }, (response) => {
      const chunks: Buffer[] = [];
      response.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
      response.on('end', () => resolve({ status: response.statusCode ?? 0, contentType: String(response.headers['content-type'] ?? ''), body: Buffer.concat(chunks).toString() }));
    }).on('error', reject);
  });
}

describe('local Vercel routing', () => {
  integration('keeps API, SPA, and assets in their correct content types', async () => {
    const valid = await request('/api/status/arapahoe-basin-co');
    expect(valid.status).toBe(200);
    expect(valid.contentType).toContain('application/json');
    expect(JSON.parse(valid.body).resortSlug).toBe('arapahoe-basin-co');

    const rejected = await request('/api/status/arapahoe-basin-co?cacheBust=1');
    expect(rejected.status).toBe(400);
    expect(rejected.contentType).toContain('application/json');

    const deepLink = await request('/trails/arapahoe-basin-co', 'text/html,application/xhtml+xml');
    expect(deepLink.status).toBe(200);
    expect(deepLink.contentType).toContain('text/html');
    expect(deepLink.body.toLowerCase()).toContain('<!doctype html>');

    const missingWorker = await request('/assets/maplibre-gl-worker-missing.js');
    expect(missingWorker.status).toBe(404);
    expect(missingWorker.contentType).not.toContain('text/html');
    expect(missingWorker.body.toLowerCase()).not.toContain('<!doctype html>');

    const workerPath = process.env.VERCEL_TEST_WORKER_PATH;
    if (workerPath) {
      const worker = await request(workerPath);
      expect(worker.status).toBe(200);
      expect(worker.contentType).toMatch(/javascript|application\/octet-stream/);
      expect(worker.body.toLowerCase()).not.toContain('<!doctype html>');
    }
  }, 30_000);
});
