/**
 * Marca todos los recursos con la versión actual (?v=X.Y.Z) para que el navegador
 * y la CDN de GitHub Pages no sirvan archivos antiguos tras publicar cambios.
 *
 * Uso:  node tools/bump-version.cjs 0.4.1     (actualiza manifest.json y las referencias)
 *       node tools/bump-version.cjs           (reaplica la versión del manifest)
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const manifestPath = path.join(root, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const version = process.argv[2] || manifest.version;
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`Versión no válida: ${version}`);
manifest.version = version;
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');

// Rutas relativas a .js/.css entre comillas: './x.js', '../core/y.js', 'js/dock/mount.js', "css/home.css", "dock.js"
const re = /(['"`])((?:\.\.?\/|js\/|css\/)[^'"`?\s]+\.(?:js|css)|(?:dock|titlebar)\.(?:js|css))(?:\?v=[\w.-]*)?\1/g;

const files = ['index.html'];
for (const f of fs.readdirSync(path.join(root, 'desktop', 'renderer'))) {
  if (/\.(js|html)$/.test(f)) files.push(path.join('desktop', 'renderer', f));
}
(function walk(dir) {
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(rel);
    else if (rel.endsWith('.js')) files.push(rel);
  }
})('js');

let changed = 0;
for (const rel of files) {
  const file = path.join(root, rel);
  const src = fs.readFileSync(file, 'utf8');
  const out = src.replace(re, (_, q, p) => `${q}${p}?v=${version}${q}`);
  if (out !== src) { fs.writeFileSync(file, out); changed++; }
}
console.log(`MySpace ${version}: ${changed} archivos actualizados`);
