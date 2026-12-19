import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const conf = JSON.parse(readFileSync(resolve(root, 'src-tauri', 'tauri.conf.json'), 'utf8'));
const version = conf.version;
const releaseDir = resolve(root, 'release');
const installer = join(releaseDir, 'MiniConverter-Setup.exe');
const signature = `${installer}.sig`;
const updateManifest = join(releaseDir, 'update', 'latest.json');

for (const file of [installer, signature, updateManifest]) {
  if (!existsSync(file)) {
    console.error(`Missing ${file}. Run "bun scripts/copy-release.mjs" and "bun scripts/prepare-update.mjs" first.`);
    process.exit(1);
  }
}

const manifest = JSON.parse(readFileSync(updateManifest, 'utf8'));
if (manifest.version !== version) {
  console.error(`Manifest version ${manifest.version} does not match app version ${version}.`);
  process.exit(1);
}

const versionedName = `Mini-Converter-${version}-Setup.exe`;
for (const name of readdirSync(releaseDir)) {
  if (name.startsWith('Mini-Converter-') && name.endsWith('-Setup.exe') && name !== versionedName) {
    rmSync(join(releaseDir, name));
  }
}
copyFileSync(installer, join(releaseDir, versionedName));
copyFileSync(updateManifest, join(releaseDir, 'latest.json'));

const files = [versionedName, 'MiniConverter-Setup.exe', 'MiniConverter-Setup.exe.sig', 'latest.json'];
const lines = files.map((name) => {
  const hash = createHash('sha256').update(readFileSync(join(releaseDir, name))).digest('hex');
  return `${hash}  ${name}`;
});
writeFileSync(join(releaseDir, 'SHA256SUMS.txt'), `${lines.join('\n')}\n`);

console.log(`Staged release files for Mini Converter ${version} in release/:`);
for (const name of [...files, 'SHA256SUMS.txt']) {
  console.log(`- ${name}`);
}
