import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packagesRoot = path.join(repositoryRoot, 'packages');

const PUBLIC_PACKAGES = Object.freeze({
  studio: '@aidevlib/bpmn-nova-studio',
  react: '@aidevlib/bpmn-nova-react',
  vue: '@aidevlib/bpmn-nova-vue',
});

const INTERNAL_MODULES = Object.freeze([
  'i18n',
  'core',
  'bpmn-model',
  'runtime',
  'theme',
  'export-svg',
  'designer',
  'viewer',
  'engine-flowable',
  'engine-activiti',
  'icons',
  'palette',
  'properties-core',
  'properties-bpmn',
  'properties-flowable',
  'properties-activiti',
  'properties-renderer',
  'properties',
  'node-presentation',
  'node-geometry',
  'renderer-svg',
  'flow-tree',
  'flow-tree-bpmn',
  'properties-flow-tree',
  'flow-tree-renderer',
]);

const STYLE_SOURCES = Object.freeze([
  'theme',
  'icons',
  'export-svg',
  'renderer-svg',
  'palette',
  'properties-renderer',
  'studio',
  'properties-flow-tree',
  'flow-tree-renderer',
]);
const KNOWN_MODULES = new Set(['studio', ...INTERNAL_MODULES]);

const SOURCE_IMPORT_PATTERN = /(['"])(?:\.\.\/)+([^/'"]+)\/src\/index\.js\1/g;

function toPosix(value) {
  return value.split(path.sep).join('/');
}

function relativeImport(fromDirectory, targetFile) {
  const relative = toPosix(path.relative(fromDirectory, targetFile));
  return relative.startsWith('.') ? relative : `./${relative}`;
}

function studioModuleOutput(outputRoot, directory) {
  return directory === 'studio'
    ? outputRoot
    : path.join(outputRoot, 'modules', directory);
}

async function resetOutputDirectory(packageRoot, outputRoot) {
  const relative = path.relative(packageRoot, outputRoot);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`Unsafe package output path: ${outputRoot}`);
  }
  await rm(outputRoot, { recursive: true, force: true });
}

function rewriteStudioImports(source, outputFile, outputRoot) {
  return source.replace(SOURCE_IMPORT_PATTERN, (match, quote, targetDirectory) => {
    if (targetDirectory === 'react' || targetDirectory === 'vue') {
      throw new Error(`Studio cannot depend on framework adapter ${targetDirectory}: ${outputFile}`);
    }
    if (!KNOWN_MODULES.has(targetDirectory)) {
      throw new Error(`Unknown Studio module ${targetDirectory}: ${outputFile}`);
    }
    const target = path.join(studioModuleOutput(outputRoot, targetDirectory), 'index.js');
    return `${quote}${relativeImport(path.dirname(outputFile), target)}${quote}`;
  });
}

const ADAPTER_IMPORT_SUBPATHS = Object.freeze({
  designer: 'designer',
  viewer: 'viewer',
  runtime: 'runtime',
  theme: 'theme',
  'export-svg': 'export-svg',
  'engine-flowable': 'flowable',
  'engine-activiti': 'activiti',
  'flow-tree': 'flow-tree',
  'flow-tree-bpmn': 'flow-tree',
  'properties-flow-tree': 'flow-tree',
  'flow-tree-renderer': 'flow-tree',
});

function rewriteAdapterImports(source) {
  return source.replace(
    SOURCE_IMPORT_PATTERN,
    (match, quote, targetDirectory) => {
      if (!KNOWN_MODULES.has(targetDirectory)) {
        throw new Error(`Unknown adapter module: ${targetDirectory}`);
      }
      const subpath = ADAPTER_IMPORT_SUBPATHS[targetDirectory];
      const specifier = subpath
        ? `@aidevlib/bpmn-nova-studio/${subpath}`
        : '@aidevlib/bpmn-nova-studio';
      return `${quote}${specifier}${quote}`;
    },
  );
}

async function copySourceTree(sourceRoot, outputRoot, transform, options = {}) {
  const entries = await readdir(sourceRoot, { withFileTypes: true });
  await mkdir(outputRoot, { recursive: true });
  for (const entry of entries) {
    if (options.skipStyles && entry.name === 'styles.css') continue;
    const sourcePath = path.join(sourceRoot, entry.name);
    const outputName = entry.name.endsWith('.jsx') ? `${entry.name.slice(0, -4)}.js` : entry.name;
    const outputPath = path.join(outputRoot, outputName);
    if (entry.isDirectory()) {
      await copySourceTree(sourcePath, outputPath, transform, options);
      continue;
    }
    if (!entry.isFile()) continue;
    if (/\.(?:js|jsx|d\.ts)$/.test(entry.name)) {
      const source = await readFile(sourcePath, 'utf8');
      await writeFile(outputPath, transform(source, outputPath));
    } else {
      await cp(sourcePath, outputPath);
    }
  }
}

async function writeStyleBundle(outputRoot) {
  const sections = [];
  for (const directory of STYLE_SOURCES) {
    const sourcePath = path.join(packagesRoot, directory, 'src', 'styles.css');
    const css = await readFile(sourcePath, 'utf8');
    sections.push(`/* @aidevlib/bpmn-nova-studio/internal/${directory} */\n${css.trim()}\n`);
  }
  await writeFile(path.join(outputRoot, 'styles.css'), `${sections.join('\n')}\n`);
}

async function buildStudio() {
  const packageRoot = path.join(packagesRoot, 'studio');
  const outputRoot = path.join(packageRoot, 'dist');
  await resetOutputDirectory(packageRoot, outputRoot);
  const transform = (source, outputFile) => rewriteStudioImports(source, outputFile, outputRoot);
  await copySourceTree(path.join(packageRoot, 'src'), outputRoot, transform, { skipStyles: true });
  for (const directory of INTERNAL_MODULES) {
    await copySourceTree(
      path.join(packagesRoot, directory, 'src'),
      studioModuleOutput(outputRoot, directory),
      transform,
      { skipStyles: true },
    );
  }
  await writeStyleBundle(outputRoot);
}

async function buildAdapter(directory) {
  const packageRoot = path.join(packagesRoot, directory);
  const outputRoot = path.join(packageRoot, 'dist');
  await resetOutputDirectory(packageRoot, outputRoot);
  await copySourceTree(
    path.join(packageRoot, 'src'),
    outputRoot,
    (source) => rewriteAdapterImports(source),
  );
  await writeStyleBundle(outputRoot);
}

function requestedPackage(argv) {
  const index = argv.indexOf('--package');
  return index >= 0 ? argv[index + 1] : null;
}

function resolveRequested(value) {
  if (!value) return Object.keys(PUBLIC_PACKAGES);
  const entry = Object.entries(PUBLIC_PACKAGES).find(
    ([directory, name]) => value === directory || value === name,
  );
  if (!entry) {
    throw new Error(
      `Unknown public package: ${value}. Expected one of ${Object.keys(PUBLIC_PACKAGES).join(', ')}`,
    );
  }
  return [entry[0]];
}

for (const directory of resolveRequested(requestedPackage(process.argv.slice(2)))) {
  if (directory === 'studio') await buildStudio();
  else await buildAdapter(directory);
  // Keep `npm pack --json` machine-readable when this script runs via prepack.
  console.error(`Built ${PUBLIC_PACKAGES[directory]}`);
}
