import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const conf = JSON.parse(readFileSync(resolve(root, 'src-tauri', 'tauri.conf.json'), 'utf8'));
const installerPrefix = `${conf.productName}_${conf.version}_`;
const bundleDir = resolve(root, 'src-tauri', 'target', 'release', 'bundle', 'nsis');
const installers = existsSync(bundleDir)
  ? readdirSync(bundleDir).filter((name) => name.startsWith(installerPrefix) && name.toLowerCase().endsWith('-setup.exe'))
  : [];
if (installers.length === 0) {
  console.error(`Kein NSIS-Installer für ${conf.productName} ${conf.version} gefunden. Zuerst "bun run build:installer" ausführen.`);
  process.exit(1);
}
const source = join(bundleDir, installers.sort()[0]);
const signatureSource = `${source}.sig`;
if (!existsSync(signatureSource)) {
  console.error(`Signatur für ${installers[0]} fehlt. Ohne Signatur funktionieren Updates nicht.`);
  process.exit(1);
}
const releaseDir = resolve(root, 'release');
const fileName = 'MiniConverter-Setup.exe';
const target = join(releaseDir, fileName);

mkdirSync(releaseDir, { recursive: true });
for (const name of readdirSync(releaseDir)) {
  if (name.toLowerCase().endsWith('.exe') && name !== fileName) {
    rmSync(join(releaseDir, name));
  }
}
copyFileSync(source, target);
copyFileSync(signatureSource, join(releaseDir, `${fileName}.sig`));

// Only the installer is a finished deliverable; remove loose app copies left in the build cache.
rmSync(resolve(root, 'src-tauri', 'target', 'release', 'mini-converter.exe'), { force: true });
rmSync(resolve(root, 'src-tauri', 'target', 'debug', 'mini-converter.exe'), { force: true });

const size = statSync(target).size;
console.log(`release/${fileName} written (${(size / 1024 / 1024).toFixed(1)} MB)`);
console.log(`release/${fileName}.sig written`);
