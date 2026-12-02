import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { parseArgs } from 'node:util';
import ts from 'typescript';

// AI modified: these requests belong to the contact demo's MSW handlers.
const contactDemo = new Set([
  'GET /api/contacts',
  'GET /api/contacts/{}',
  'POST /api/contacts',
  'PATCH /api/contacts/{}',
  'GET /api/operations/{}',
]);
const methods = new Map(
  ['get', 'post', 'patch', 'put', 'delete', 'head', 'options', 'download'].map((name) => [
    name,
    name === 'download' ? 'GET' : name.toUpperCase(),
  ]),
);
const shape = (path) => path.split(/[?#]/, 1)[0].replace(/\{[^/{}]*\}/g, '{}');
function sourceFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(dir, entry.name);
    return entry.isDirectory()
      ? sourceFiles(path)
      : /(?<!\.test)(?<!\.spec)(?<!\.d)\.ts$/.test(entry.name)
        ? [path]
        : [];
  });
}

// Resolve the static parts of paths, including local constants used by generated modules and SSE.
function routePath(node, checker, seen = new Set()) {
  if (!node || seen.has(node)) return;
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node))
    return routePath(node.expression, checker, seen);
  if (ts.isTemplateExpression(node))
    return node.head.text + node.templateSpans.map((span) => '{}' + span.literal.text).join('');
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const prefix = routePath(node.left, checker, seen);
    if (prefix === undefined) return;
    return prefix + (routePath(node.right, checker, seen) ?? '{}');
  }
  if (ts.isIdentifier(node)) {
    const decl = checker.getSymbolAtLocation(node)?.valueDeclaration;
    if (decl && ts.isVariableDeclaration(decl) && decl.parent.flags & ts.NodeFlags.Const) {
      return routePath(decl.initializer, checker, new Set([...seen, node]));
    }
  }
}

function fetchMethod(options, checker) {
  if (!options) return 'GET';
  if (!ts.isObjectLiteralExpression(options)) return 'UNKNOWN';
  // Only an explicit method after the last spread determines the final HTTP verb.
  let method = 'GET';
  for (const property of options.properties) {
    if (ts.isSpreadAssignment(property)) method = 'UNKNOWN';
    else if (property.name?.getText().replace(/['"]/g, '') === 'method') {
      method =
        (ts.isPropertyAssignment(property) &&
          routePath(property.initializer, checker)?.toUpperCase()) ||
        'UNKNOWN';
    }
  }
  return method;
}

function requestTarget(node, checker) {
  if (!ts.isNewExpression(node) && !ts.isCallExpression(node)) return;
  const callee = node.expression.getText();
  if (['EventSource', 'window.EventSource', 'globalThis.EventSource'].includes(callee))
    return { method: 'GET', base: '' };
  if (['fetch', 'window.fetch', 'globalThis.fetch'].includes(callee))
    return { method: fetchMethod(node.arguments?.[1], checker), base: '' };
  if (!ts.isPropertyAccessExpression(node.expression)) return;
  const access = node.expression;
  const declarations = checker.getSymbolAtLocation(access.expression)?.declarations ?? [];
  const isClient =
    ['apiClient', 'http'].includes(access.expression.getText()) ||
    declarations.some((decl) => {
      if (ts.isImportSpecifier(decl)) return (decl.propertyName ?? decl.name).text === 'apiClient';
      return (
        ts.isVariableDeclaration(decl) &&
        decl.initializer &&
        ts.isCallExpression(decl.initializer) &&
        decl.initializer.expression.getText() === 'createHttpClient'
      );
    });
  if (isClient) return { method: methods.get(access.name.text) ?? 'UNKNOWN', base: '/api' };
}

export function checkRoutes(root, spec) {
  const files = ['src/api', 'src/features'].flatMap((dir) => sourceFiles(resolve(root, dir)));
  const program = ts.createProgram(files, { noResolve: true, noLib: true });
  const checker = program.getTypeChecker();
  const routes = new Set(
    Object.entries(spec.paths).flatMap(([path, operations]) =>
      Object.keys(operations).map((method) => method.toUpperCase() + ' ' + shape(path)),
    ),
  );
  const errors = [];
  let checked = 0;
  for (const filename of files) {
    const file = program.getSourceFile(filename);
    const name = relative(root, filename).replaceAll('\\', '/');
    function inspect(node) {
      const target = requestTarget(node, checker);
      if (target) {
        const path = routePath(node.arguments?.[0], checker);
        const location =
          name + ':' + (file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1);
        if (!path || (!path.startsWith('/') && !/^https?:\/\//.test(path)))
          errors.push(location + ' cannot resolve a static request path');
        else if (
          !path.startsWith('//') &&
          (target.base || path.startsWith('/api/')) &&
          path.startsWith('/')
        ) {
          const key = target.method + ' ' + shape(target.base + path);
          if (!(name === 'src/api/contacts/index.ts' && contactDemo.has(key))) {
            checked++;
            if (!routes.has(key)) errors.push(location + ' ' + key + ' missing from OpenAPI');
          }
        }
      }
      ts.forEachChild(node, inspect);
    }
    inspect(file);
  }
  return { checked, errors };
}

if (import.meta.main) {
  const { values } = parseArgs({
    args: process.argv.slice(2).filter((arg) => arg !== '--'),
    options: {
      openapi: { type: 'string', default: '../gnester-lite/openapi.json' },
      strict: { type: 'boolean' },
    },
  });
  const path = resolve(values.openapi);
  if (!existsSync(path)) {
    console.warn(
      'OpenAPI file missing: ' + path + '. Use --openapi <file> to select the backend snapshot.',
    );
    if (values.strict) process.exitCode = 1;
  } else {
    const { checked, errors } = checkRoutes(process.cwd(), JSON.parse(readFileSync(path, 'utf8')));
    if (errors.length) {
      console.error(errors.join('\n'));
      process.exitCode = 1;
    } else console.log('OpenAPI matched ' + checked + ' frontend requests.');
  }
}
