import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

test('validates the subject of a Git commit message file', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'commit-subject-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const messageFile = join(directory, 'COMMIT_EDITMSG');
  for (const [subject, status] of [
    ['docs: add guide', 0],
    ['fix(auth)!: change session contract\n\nDetails', 0],
    ['Merge branch "main"', 0],
    ['Revert "docs: add guide"', 0],
    ['fixup! old subject', 0],
    ['squash! old subject', 0],
    ['update docs', 1],
    ['wip: docs', 1],
    ['docs:  ', 1],
    ['docs: ' + 'x'.repeat(100), 1],
  ]) {
    writeFileSync(messageFile, subject);
    assert.equal(
      spawnSync(process.execPath, ['scripts/check-commit-msg.mjs', messageFile]).status,
      status,
      subject,
    );
  }
});
