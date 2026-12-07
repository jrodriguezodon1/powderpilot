import { describe, expect, it } from 'bun:test';
import { join } from 'node:path';

describe('trail updater provenance', () => {
  it('reads the upstream build finish time separately from local generation time', () => {
    const script = join(import.meta.dir, '..', 'update-trail-data.py');
    const probe = `import importlib.util, json, pathlib, sys\nsys.dont_write_bytecode=True\np=pathlib.Path(r'${script}')\ns=importlib.util.spec_from_file_location('updater',p);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)\nprint(m.read_upstream_build_timestamp({'run':{'finishedAt':'2026-12-07T01:03:23.426Z'}}))`;
    const result = Bun.spawnSync(['python3', '-c', probe]);
    expect(result.exitCode).toBe(0);
    expect(result.stdout.toString().trim()).toBe('2026-12-07T01:03:23.426Z');
  });
});