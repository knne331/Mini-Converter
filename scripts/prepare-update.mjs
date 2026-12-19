import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const conf = JSON.parse(readFileSync(resolve(root, 'src-tauri', 'tauri.conf.json'), 'utf8'));
const version = conf.version;
const releaseDir = resolve(root, 'release');
const installer = join(releaseDir, 'MiniConverter-Setup.exe');
const signatureFile = join(releaseDir, 'MiniConverter-Setup.exe.sig');

if (!existsSync(installer) || !existsSync(signatureFile)) {
  console.error('Installer oder Signatur fehlt in release/. Zuerst "bun run build:installer" und "bun scripts/copy-release.mjs" ausführen.');
  process.exit(1);
}
const signature = readFileSync(signatureFile, 'utf8').trim();
if (!signature) {
  console.error('Die Update-Signatur ist leer.');
  process.exit(1);
}

const baseUrl = (
  process.env.MINI_UPDATE_BASE_URL ||
  `https://github.com/knne331/mini-converter-updates/releases/download/v${version}`
).replace(/\/+$/, '');
const notes = process.env.MINI_UPDATE_NOTES || `Version ${version}: Explorer-Untermenü „Umwandeln in“ repariert.`;
const manifest = {
  version,
  notes,
  pub_date: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
  platforms: {
    'windows-x86_64': {
      signature,
      url: `${baseUrl}/MiniConverter-Setup.exe`,
    },
  },
};

const updateDir = join(releaseDir, 'update');
mkdirSync(updateDir, { recursive: true });
writeFileSync(join(updateDir, 'latest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
copyFileSync(installer, join(updateDir, 'MiniConverter-Setup.exe'));
copyFileSync(signatureFile, join(updateDir, 'MiniConverter-Setup.exe.sig'));
console.log(`release/update/latest.json für Version ${version} geschrieben.`);
console.log(`Installer-Adresse: ${manifest.platforms['windows-x86_64'].url}`);
