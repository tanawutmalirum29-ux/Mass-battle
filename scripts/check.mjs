import { readFile, stat } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(await readFile(resolve(root, 'simverse.game.json'), 'utf8'));
const pkg = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));
if (manifest.version !== pkg.version) throw Error('Manifest/package version mismatch');
if (manifest.schemaVersion !== 1 || manifest.enabled !== true || manifest.source.type !== 'directory') throw Error('Invalid game manifest');
const gameRoot = resolve(root, manifest.source.root);
const html = await readFile(resolve(gameRoot, manifest.source.entry), 'utf8');
const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(match => match[1]);
for (const path of refs) {
  if (/^(?:https?:|\/\/|data:)/i.test(path)) throw Error('Runtime must not require remote or inline transport assets: ' + path);
  const absolute = resolve(gameRoot, path);
  if (!absolute.startsWith(gameRoot + '/')) throw Error('Asset escapes game directory: ' + path);
  if (!(await stat(absolute)).isFile()) throw Error('Missing asset: ' + path);
}
const scripts = [...html.matchAll(/<script\s+src="([^"]+)"[^>]*><\/script>/g)].map(match => match[1]);
const source = [];
for (const path of scripts) {
  const text = await readFile(resolve(gameRoot, path), 'utf8');
  new vm.Script(text, { filename: path });
  if (/sourceMappingURL=/.test(text)) throw Error('Unexpected source map in runtime: ' + path);
  source.push(text);
}
new vm.Script(source.join('\n;\n'), { filename: 'combined-runtime.js' });
let bytes = 0;
for (const path of [manifest.source.entry, ...refs]) bytes += (await stat(resolve(gameRoot, path))).size;
const readme = await readFile(resolve(root, 'README.md'), 'utf8');
if (!readme.includes(pkg.version) || !html.includes('v' + pkg.version)) throw Error('Displayed version differs from package');
console.log(`Checked ${scripts.length} runtime scripts, ${refs.length + 1} packaged files, ${bytes.toLocaleString()} bytes; version ${pkg.version}.`);
