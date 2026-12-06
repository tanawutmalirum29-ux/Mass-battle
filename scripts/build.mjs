import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import {exportScreenplay} from './export-screenplay.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(await readFile(resolve(root, 'simverse.game.json'), 'utf8'));
const gameRoot = resolve(root, manifest.source.root);
let html = await readFile(resolve(gameRoot, manifest.source.entry), 'utf8');
for (const match of [...html.matchAll(/<link\s+rel="stylesheet"\s+href="([^"]+)"[^>]*>/g)]) {
  const css = await readFile(resolve(gameRoot, match[1]), 'utf8');
  html = html.replace(match[0], () => `<style>\n${css}\n</style>`);
}
for (const match of [...html.matchAll(/<script\s+src="([^"]+)"[^>]*><\/script>/g)]) {
  const js = await readFile(resolve(gameRoot, match[1]), 'utf8');
  new vm.Script(js, { filename: match[1] });
  html = html.replace(match[0], () => `<script>\n${js.replace(/<\/script/gi, '<\\/script')}\n</script>`);
}
if (/<(?:script|link)\b[^>]*(?:src|href)=/i.test(html)) throw Error('Unbundled runtime asset');
await mkdir(resolve(root, 'dist'), { recursive: true });
const filename = `Mass-Battle-SimVerse-v${manifest.version}.html`;
await writeFile(resolve(root, 'dist', filename), html);
await exportScreenplay(gameRoot,resolve(root,'dist'));
console.log(`Built dist/${filename} (${Buffer.byteLength(html).toLocaleString()} bytes, fully offline).`);
