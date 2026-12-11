'use strict';
// Bundles a deployable artifact into dist/ (no extra dependencies).
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

['server.js', 'db.js', 'constants.js', 'README.md', 'package-lock.json'].forEach((f) => {
  const src = path.join(root, f);
  if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dist, f));
});
fs.cpSync(path.join(root, 'public'), path.join(dist, 'public'), { recursive: true });

const pkg = require(path.join(root, 'package.json'));
const deployPkg = {
  name: pkg.name,
  version: pkg.version,
  description: pkg.description,
  main: pkg.main,
  scripts: { start: 'node server.js' },
  engines: { node: '>=18' },
  dependencies: pkg.dependencies,
};
fs.writeFileSync(path.join(dist, 'package.json'), JSON.stringify(deployPkg, null, 2) + '\n');

console.log('Build complete: ' + dist);
console.log('Deploy: copy dist/, run "npm ci --omit=dev" (or npm install --omit=dev), then "npm start".');
