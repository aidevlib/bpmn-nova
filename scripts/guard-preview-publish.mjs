import { readFile } from 'node:fs/promises';
import path from 'node:path';

const packageRoot = process.cwd();
const manifestPath = path.join(packageRoot, 'package.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
const tag = process.env.npm_config_tag || 'latest';
const isPrerelease = String(manifest.version || '').includes('-');

if (isPrerelease && tag !== 'preview') {
  console.error(
    `Refusing to publish ${manifest.name}@${manifest.version} with dist-tag "${tag}". `
    + 'Preview versions must be published with --tag preview.',
  );
  process.exit(1);
}

console.log(`Publish guard accepted ${manifest.name}@${manifest.version} with dist-tag "${tag}".`);
