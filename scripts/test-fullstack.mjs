import { startSmokeModel } from './ai-smoke-model.mjs';
import { randomUUID, randomBytes } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { cp, mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';

const frontend = fileURLToPath(new URL('../', import.meta.url));
const backend = resolve(process.env.GNESTER_ROOT || resolve(frontend, '../gnester-lite'));
// AI modified: check the selected backend before allocating a smoke database.
execFileSync(
  process.execPath,
  ['scripts/check-api-contract.mjs', '--strict', '--openapi', join(backend, 'openapi.json')],
  { cwd: frontend, stdio: 'inherit' },
);
const { Client } = createRequire(join(backend, 'package.json'))('pg');
const databaseName = 'gnester_smoke_' + randomUUID().replaceAll('-', '');
const database = {
  host: '127.0.0.1',
  port: Number(process.env.TEST_DATABASE_PORT ?? 15432),
  user: process.env.TEST_DATABASE_USERNAME ?? 'gnester_lite',
  password: process.env.TEST_DATABASE_PASSWORD ?? 'gnester_lite_local',
};
async function availablePort() {
  const server = createServer();
  await new Promise((accept, reject) =>
    server.once('error', reject).listen(0, '127.0.0.1', accept),
  );
  const port = server.address().port;
  await new Promise((accept) => server.close(accept));
  return String(port);
}

const connection = new Client({ ...database, database: 'postgres' });
await connection.connect();
let createdDatabase = false;
let runtimeDirectory;
let model;
try {
  // AI modified: each run owns its database, credentials and upload directory, including failed runs.
  await connection.query('CREATE DATABASE "' + databaseName + '"');
  createdDatabase = true;
  runtimeDirectory = await mkdtemp(join(tmpdir(), 'gnester-smoke-'));
  await cp(join(backend, 'config/default.yaml'), join(runtimeDirectory, 'config/default.yaml'));
  await cp(join(backend, 'package.json'), join(runtimeDirectory, 'package.json'));
  await symlink(join(backend, 'node_modules'), join(runtimeDirectory, 'node_modules'), 'dir');
  const env = {
    ...process.env,
    NODE_ENV: 'production',
    AUTHENTICATOR_KEY: randomBytes(32).toString('hex'),
    DATABASE_HOST: database.host,
    DATABASE_PORT: String(database.port),
    DATABASE_USERNAME: database.user,
    DATABASE_PASSWORD: database.password,
    DATABASE_NAME: databaseName,
    DATABASE_SSL: 'false',
    HOST: '127.0.0.1',
    PORT: await availablePort(),
    LOG_FORMAT: 'json',
    COOKIE_SECURE: 'false',
    STORAGE_DRIVER: 'local',
    STORAGE_LOCAL_DIR: join(runtimeDirectory, 'uploads'),
    TRUST_PROXY: 'false',
  };
  // AI modified: verify AI on the minimal backend, without external credentials or other extensions.
  if (process.env.FULLSTACK_AI === '1') {
    model = await startSmokeModel();
    Object.assign(env, {
      APP_EXTENSIONS: 'ai',
      VITE_AI_ENABLED: 'true',
      AI_BASE_URL: 'http://127.0.0.1:' + model.address().port,
      AI_API_KEY: 'fixture-only',
      AI_MODEL: 'fixture',
      AI_PROVIDER: process.env.AI_PROVIDER ?? 'openai',
    });
  }
  // Keep the smoke server independent from concurrent builds in the backend checkout.
  execFileSync(
    process.execPath,
    [
      'node_modules/typescript/bin/tsc',
      '-p',
      'tsconfig.build.json',
      '--outDir',
      join(runtimeDirectory, 'dist'),
      '--incremental',
      'false',
    ],
    { cwd: backend, stdio: 'inherit' },
  );
  execFileSync(
    process.execPath,
    ['node_modules/typeorm/cli.js', 'migration:run', '-d', 'dist/database/data-source.js'],
    { cwd: runtimeDirectory, env, stdio: ['ignore', 'ignore', 'inherit'] },
  );
  const bootstrap = execFileSync(process.execPath, ['dist/commands/admin-init.js', 'smoke-admin'], {
    cwd: runtimeDirectory,
    env,
    encoding: 'utf8',
  });
  const temporaryPassword = /^Temporary Password \(shown once\): (.+)$/m.exec(bootstrap)?.[1];
  if (!temporaryPassword)
    throw new Error('No temporary credential was issued for the smoke database.');
  const runner = spawn(
    process.execPath,
    [
      'node_modules/@playwright/test/cli.js',
      'test',
      '--config',
      'playwright.fullstack.config.ts',
      ...process.argv.slice(2),
    ],
    {
      cwd: frontend,
      stdio: 'inherit',
      env: {
        ...env,
        NODE_ENV: 'development',
        FULLSTACK_RUNTIME: runtimeDirectory,
        FULLSTACK_WEB_PORT: await availablePort(),
        FULLSTACK_TEMP_PASSWORD: temporaryPassword,
      },
    },
  );
  const stopRunner = () => runner.kill('SIGTERM');
  process.once('SIGINT', stopRunner);
  process.once('SIGTERM', stopRunner);
  try {
    process.exitCode = await new Promise((accept, reject) => {
      runner.once('error', reject);
      runner.once('exit', (code) => accept(code ?? 1));
    });
  } finally {
    process.off('SIGINT', stopRunner);
    process.off('SIGTERM', stopRunner);
  }
} finally {
  try {
    if (createdDatabase)
      await connection.query('DROP DATABASE "' + databaseName + '" WITH (FORCE)');
  } finally {
    model?.close();
    await connection.end();
    if (runtimeDirectory) await rm(runtimeDirectory, { recursive: true, force: true });
  }
}
