import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

// AI modified: inspect emitted module ownership as well as visible text, not just a successful build.
const files = await readdir('dist', { recursive: true });
for (const filename of files) {
  if (/mockServiceWorker|ContactMockControls|mock-store/.test(filename))
    throw new Error(`Mock 文件进入生产产物: ${filename}`);
  if (!/\.(js|html|css|json)$/.test(filename)) continue;
  const content = await readFile(join('dist', filename), 'utf8');
  if (
    /_mock\/(?:contacts|auth)|contact1@example\.test|gvueter-contact-example|gvueter-auth-mock|demo-only|lin\.wei|mockServiceWorker|模拟场景|重置模拟数据/.test(
      content,
    )
  ) {
    throw new Error(`Mock 内容进入生产产物: ${filename}`);
  }
}
console.log('Production artifact isolation passed.');
