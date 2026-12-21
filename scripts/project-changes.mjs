import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

// AI modified: preflight every target in both projects before the first write.
export class ProjectChanges {
  files = new Map();
  directories = new Set();
  constructor(root) {
    this.root = realpathSync(root);
  }
  path(name) {
    const file = resolve(this.root, name),
      parts = relative(this.root, file).split(sep);
    if (!parts[0] || parts.includes('..')) throw Error('Invalid project path: ' + name);
    let current = this.root;
    for (const part of parts) {
      current = join(current, part);
      if (existsSync(current) && lstatSync(current).isSymbolicLink())
        throw Error('Symlink target: ' + current);
    }
    return file;
  }
  read(name) {
    return this.files.get(name)?.after ?? readFileSync(this.path(name), 'utf8');
  }
  write(name, content, { create = false, force = false } = {}) {
    // AI modified: later edits and formatting must keep the first snapshot, including a missing file.
    const file = this.path(name),
      pending = this.files.get(name),
      before = pending ? pending.before : existsSync(file) ? readFileSync(file) : null;
    if (create && before && !force) throw Error('File already exists: ' + file);
    if (before?.equals(Buffer.from(content))) {
      this.files.delete(name);
      return;
    }
    this.files.set(name, { before, after: content });
  }
  change(name, update) {
    const before = this.read(name);
    this.write(name, update(before));
  }
  insert(name, anchor, addition) {
    this.change(name, (source) => {
      if (source.split(anchor).length !== 2)
        throw Error('Registration point missing or ambiguous in ' + name + ': ' + anchor);
      // AI modified: a later module can insert another entry between this anchor and our line.
      const afterAnchor = source.slice(source.indexOf(anchor) + anchor.length);
      const indent = addition.match(/^\n( +)/)?.[1] ?? '';
      const lines = afterAnchor.split('\n').slice(1);
      const end = lines.findIndex((line) => line.trim() && !line.startsWith(indent));
      if ((end < 0 ? lines : lines.slice(0, end)).includes(addition.slice(1))) return source;
      // AI modified: treat dollar signs in user-provided labels literally.
      return source.replace(anchor, () => anchor + addition);
    });
  }
  remove(name) {
    const file = this.path(name);
    if (!existsSync(file)) return;
    const stat = lstatSync(file);
    // AI modified: cleanup may prune empty parents but must never recursively delete user files.
    if (!stat.isFile()) throw Error('Expected a file: ' + name);
    this.files.set(name, { before: readFileSync(file), after: null });
    this.directories.add(dirname(name));
  }
}
export function applyChanges(projects, apply) {
  const completed = [],
    createdDirs = [];
  try {
    for (const project of projects)
      for (const [name, { before, after }] of project.files) {
        const file = project.path(name);
        console.log((after === null ? 'delete' : before ? 'update' : 'create') + ' ' + file);
        if (!apply) continue;
        if (before ? !existsSync(file) || !readFileSync(file).equals(before) : existsSync(file))
          throw Error('File changed during planning: ' + file);
        if (after === null) unlinkSync(file);
        else {
          let dir = dirname(file);
          const missing = [];
          while (!existsSync(dir)) {
            missing.unshift(dir);
            dir = dirname(dir);
          }
          for (const entry of missing) {
            mkdirSync(entry);
            createdDirs.push(entry);
          }
          writeFileSync(file, after, { flag: before ? 'w' : 'wx' });
        }
        completed.push({ file, before });
      }
    if (apply)
      for (const project of projects)
        for (const dir of project.directories) {
          const file = project.path(dir);
          if (existsSync(file) && !readdirSync(file).length) rmdirSync(file);
        }
  } catch (error) {
    for (const { file, before } of completed.reverse()) {
      if (before) {
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, before);
      } else unlinkSync(file);
    }
    for (const dir of createdDirs.reverse())
      if (existsSync(dir) && !readdirSync(dir).length) rmdirSync(dir);
    throw error;
  }
}
