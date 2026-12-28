import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const html = read('index.html');
const app = read('app.js');

test('tous les éléments utilisés par app.js existent dans index.html', () => {
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]));
  const references = [...app.matchAll(/byId\('([^']+)'\)/g)].map((match) => match[1]);

  assert.ok(references.length > 20);
  for (const id of references) {
    assert.ok(ids.has(id), `Élément #${id} absent du HTML`);
  }
});

test('les ressources locales référencées par le HTML existent', () => {
  const references = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((match) => match[1]);

  assert.ok(references.length >= 6);
  for (const reference of references) {
    assert.ok(existsSync(new URL(`../${reference}`, import.meta.url)), `Ressource absente : ${reference}`);
  }
});

test('le manifeste déclare une application autonome avec des icônes PNG valides', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));

  assert.equal(manifest.lang, 'fr');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.deepEqual(manifest.icons.map((icon) => icon.sizes).sort(), ['192x192', '512x512']);

  for (const icon of manifest.icons) {
    const url = new URL(`../${icon.src}`, import.meta.url);
    const png = readFileSync(url);
    const [width, height] = icon.sizes.split('x').map(Number);
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16), width);
    assert.equal(png.readUInt32BE(20), height);
  }
});

test('toutes les ressources du cache hors ligne existent', () => {
  const worker = read('sw.js');
  const shell = worker.match(/const APP_SHELL = \[([\s\S]*?)\];/);
  assert.ok(shell);
  const assets = [...shell[1].matchAll(/'\.\/([^']*)'/g)].map((match) => match[1] || 'index.html');

  assert.ok(assets.length >= 8);
  for (const asset of assets) {
    assert.ok(existsSync(new URL(`../${asset}`, import.meta.url)), `Ressource hors ligne absente : ${asset}`);
  }
});

test('le HTML ne charge aucun script ou style distant', () => {
  assert.doesNotMatch(html, /<script[^>]+src="https?:\/\//);
  assert.doesNotMatch(html, /<link[^>]+href="https?:\/\//);
});
