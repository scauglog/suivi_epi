import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';

const DOMAIN_DIR = 'front/js/domain';
const APP_DIR = 'front/js/application';

function importPaths(filePath) {
  const src = readFileSync(filePath, 'utf8');
  const paths = [];
  const re = /import\s+(?:[^;]*?\s+from\s+)?['"]([^'"]+)['"]/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    paths.push(m[1]);
  }
  return paths;
}

function resolveImportPath(importPath, fromFile) {
  if (!importPath.startsWith('.')) return null;
  return join(dirname(fromFile), importPath);
}

function collectJsFiles(dir) {
  const files = [];
  function walk(d) {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.js')) files.push(full);
    }
  }
  walk(dir);
  return files;
}

test('domain/ modules import nothing outside domain/', () => {
  const files = collectJsFiles(DOMAIN_DIR);
  for (const file of files) {
    for (const imp of importPaths(file)) {
      const resolved = resolveImportPath(imp, file);
      if (!resolved) continue;
      const relDir = relative(DOMAIN_DIR, dirname(resolved));
      if (relDir === '' || !relDir.startsWith('..')) continue;
      assert.fail(file + ' imports outside domain/: ' + imp);
    }
  }
});

test('application/ modules never import from adapters/', () => {
  const files = collectJsFiles(APP_DIR);
  for (const file of files) {
    for (const imp of importPaths(file)) {
      const resolved = resolveImportPath(imp, file);
      if (!resolved) continue;
      if (resolved.includes(sep + 'adapters' + sep)) {
        assert.fail(file + ' imports from adapters/: ' + imp);
      }
    }
  }
});
