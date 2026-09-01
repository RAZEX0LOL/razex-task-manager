import { spawnSync } from 'node:child_process';
import { readdir } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const ignoredDirectories = new Set(['node_modules', 'coverage']);

async function collectJavaScriptFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    if (ignoredDirectories.has(entry.name)) continue;
    const url = new URL(entry.name + (entry.isDirectory() ? '/' : ''), directory);
    if (entry.isDirectory()) {
      files.push(...await collectJavaScriptFiles(url));
    } else if (/\.(?:js|mjs)$/.test(entry.name)) {
      files.push(url);
    }
  }

  return files;
}

const files = await collectJavaScriptFiles(root);
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file.pathname], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status || 1);
}

console.log(`Syntax checked ${files.length} server files.`);
