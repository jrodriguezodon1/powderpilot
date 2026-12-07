import { describe, expect, it } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = join(import.meta.dir, '..', '..');

describe('Vercel deployment contract', () => {
  it('uses supported Node 24 and preserves functions/assets before the SPA fallback', async () => {
    const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
    const config = JSON.parse(await readFile(join(root, 'vercel.json'), 'utf8'));
    expect(pkg.engines?.node).toBe('24.x');
    expect(config.rewrites).toContainEqual({ source: '/api/status/:slug', destination: '/api/status/[slug]?slug=:slug' });
    expect(config.rewrites).toContainEqual({ source: '/api/:path*', destination: '/api/not-found' });
    expect(config.rewrites).toContainEqual({ source: '/assets/:path*', destination: '/api/not-found' });
    expect(config.rewrites.at(-1)).toEqual({ source: '/:path*', has: [{ type: 'header', key: 'accept', value: '.*text/html.*' }], destination: '/index.html' });
  });
});