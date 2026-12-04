import { readFileSync } from 'node:fs';

// AI modified: inspect only the subject so multiline bodies and Git-generated commits work.
const [subject] = readFileSync(process.argv[2], 'utf8').split(/\r?\n/);
const gitSubject = /^(?:Merge |Revert "|fixup! |squash! ).+/;
const conventional =
  /^(?:feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(?:\([a-z0-9._/-]+\))?!?: \S.*$/;
if (!gitSubject.test(subject) && (!conventional.test(subject) || subject.length > 100)) {
  console.error(
    'Use a Conventional Commit subject up to 100 characters, e.g. fix(session): restore after reconnect.',
  );
  process.exitCode = 1;
}
