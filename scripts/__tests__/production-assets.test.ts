import { describe, expect, it } from 'bun:test';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

describe('production map worker', () => {
  it('emits a hashed JavaScript worker instead of an HTML fallback', async () => {
    const assets = join(import.meta.dir, '..', '..', 'dist', 'assets');
    const names = await readdir(assets);
    const worker = names.find((name) => /^maplibre-gl-worker-[\w-]+\.js$/.test(name));
    expect(worker).toBeDefined();
    const content = await readFile(join(assets, worker!), 'utf8');
    expect(content.slice(0, 200).toLowerCase()).not.toContain('<!doctype html');
    expect(content.length).toBeGreaterThan(100_000);
  });
});
