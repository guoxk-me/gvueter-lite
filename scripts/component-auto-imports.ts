import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import ts from 'typescript';

interface PublicComponentImport {
  name: string;
  from: string;
}

export function discoverPublicComponents(root: string): PublicComponentImport[] {
  const componentsRoot = resolve(root, 'src/components');
  const entries: string[] = [];
  for (const directory of readdirSync(componentsRoot, { withFileTypes: true })) {
    if (!directory.isDirectory()) continue;
    const owner = join(componentsRoot, directory.name);
    if (directory.name === 'ui') {
      for (const ui of readdirSync(owner, { withFileTypes: true })) {
        if (ui.isDirectory() && existsSync(join(owner, ui.name, 'index.ts')))
          entries.push(join(owner, ui.name, 'index.ts'));
      }
    } else if (existsSync(join(owner, 'index.ts'))) {
      entries.push(join(owner, 'index.ts'));
    }
  }

  const imports = new Map<string, PublicComponentImport>();
  // AI modified: discover only explicit Vue exports; helpers, private files and page trees stay local.
  for (const entry of entries.sort()) {
    const source = ts.createSourceFile(entry, readFileSync(entry, 'utf8'), ts.ScriptTarget.Latest);
    for (const statement of source.statements) {
      if (
        !ts.isExportDeclaration(statement) ||
        statement.isTypeOnly ||
        !statement.moduleSpecifier ||
        !ts.isStringLiteral(statement.moduleSpecifier) ||
        !statement.moduleSpecifier.text.endsWith('.vue') ||
        !statement.exportClause ||
        !ts.isNamedExports(statement.exportClause)
      )
        continue;
      for (const exported of statement.exportClause.elements) {
        if (exported.isTypeOnly || exported.propertyName?.text !== 'default') continue;
        const name = exported.name.text;
        if (imports.has(name)) throw new Error(`Duplicate public component: ${name}`);
        imports.set(name, {
          name,
          from: `@/${relative(resolve(root, 'src'), entry)
            .replaceAll('\\', '/')
            .replace(/\/index\.ts$/, '')}`,
        });
      }
    }
  }
  return [...imports.values()];
}
