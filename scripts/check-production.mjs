import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

// AI modified: inspect emitted module ownership as well as visible text, not just a successful build.
const files = await readdir('dist', { recursive: true });
for (const filename of files) {
  if (/mockServiceWorker|mock-store|users-roles-handlers|demo-password/.test(filename))
    throw new Error(`Mock 文件进入生产产物: ${filename}`);
  if (!/\.(js|html|css|json)$/.test(filename)) continue;
  const content = await readFile(join('dist', filename), 'utf8');
  if (/_mock\/auth|gvueter-auth-mock|demo-only|lin\.wei|mockServiceWorker|模拟场景/.test(content)) {
    throw new Error(`Mock 内容进入生产产物: ${filename}`);
  }
}
console.log('Production artifact isolation passed.');
