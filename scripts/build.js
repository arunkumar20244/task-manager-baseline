// Bundles a deployable artifact into dist/.
// Native sqlite3 is not copied; run `npm install --omit=dev` inside dist/ on the target.
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

for (const f of ['server.js', 'db.js', 'README.md', 'package-lock.json']) {
  const src = path.join(root, f);
  if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dist, f));
}
fs.cpSync(path.join(root, 'public'), path.join(dist, 'public'), { recursive: true });

const pkg = require(path.join(root, 'package.json'));
const deployPkg = {
  name: pkg.name,
  version: pkg.version,
  description: pkg.description,
  main: pkg.main,
  scripts: { start: 'node server.js' },
  dependencies: pkg.dependencies,
  engines: pkg.engines
};
fs.writeFileSync(path.join(dist, 'package.json'), JSON.stringify(deployPkg, null, 2) + '\n');

console.log('Build complete: dist/ (run "npm install --omit=dev" then "npm start" there)');
