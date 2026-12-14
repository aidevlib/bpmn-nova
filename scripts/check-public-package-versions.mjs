import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifests = Object.freeze({
  root: 'package.json',
  studio: 'packages/studio/package.json',
  react: 'packages/react/package.json',
  vue: 'packages/vue/package.json',
});

const entries = await Promise.all(Object.entries(manifests).map(async ([name, relativePath]) => {
  const source = await readFile(path.join(repositoryRoot, relativePath), 'utf8');
  return [name, JSON.parse(source)];
}));
const packages = Object.fromEntries(entries);
const expectedVersion = packages.root.version;
const errors = [];

for (const name of ['studio', 'react', 'vue']) {
  if (packages[name].version !== expectedVersion) {
    errors.push(`${packages[name].name} uses ${packages[name].version}; expected ${expectedVersion}.`);
  }
}

for (const name of ['react', 'vue']) {
  const studioVersion = packages[name].dependencies?.['@aidevlib/bpmn-nova-studio'];
  if (studioVersion !== expectedVersion) {
    errors.push(`${packages[name].name} depends on @aidevlib/bpmn-nova-studio@${studioVersion || '(missing)'}; expected the exact version ${expectedVersion}.`);
  }
}

if (errors.length) {
  console.error(`Public package version check failed:\n- ${errors.join('\n- ')}`);
  process.exit(1);
}

console.log(`Public package versions are aligned at ${expectedVersion}.`);
