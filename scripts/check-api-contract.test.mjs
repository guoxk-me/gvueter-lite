import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkRoutes } from './check-api-contract.mjs';

test('checks literal paths, parameters, constants and event streams with method and source location', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'contract-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'src/features/example');
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, 'example.ts'),
    [
      "const base='/items';",
      'apiClient.post(base, {});',
      'apiClient.get(`/items/${encodeURIComponent(id)}`);',
      "const events='/api/events?' + new URLSearchParams();",
      'new EventSource(events);',
      "fetch('/api/items/' + id, {method:'DELETE'});",
    ].join('\n'),
  );
  const spec = {
    paths: {
      '/api/items': { post: {} },
      '/api/items/{id}': { get: {}, delete: {} },
      '/api/events': { get: {} },
    },
  };
  assert.deepEqual(checkRoutes(root, spec), { checked: 4, errors: [] });
  delete spec.paths['/api/items'].post;
  delete spec.paths['/api/events'];
  assert.deepEqual(checkRoutes(root, spec).errors, [
    'src/features/example/example.ts:2 POST /api/items missing from OpenAPI',
    'src/features/example/example.ts:5 GET /api/events missing from OpenAPI',
  ]);
});
test('standalone checkout warns unless strict checking is requested', () => {
  const args = ['scripts/check-api-contract.mjs', '--openapi', '/missing-gvueter-openapi.json'];
  execFileSync(process.execPath, args, { stdio: 'pipe' });
  assert.throws(
    () => execFileSync(process.execPath, [...args, '--strict'], { stdio: 'pipe' }),
    (error) => error.status === 1 && /OpenAPI file missing/.test(error.stderr),
  );
});
