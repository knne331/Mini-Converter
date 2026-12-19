import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const keyPath = process.env.MINI_UPDATER_KEY_FILE || resolve(root, 'src-tauri', 'keys', 'updater.key');
if (!existsSync(keyPath)) {
  console.error(`Signierschlüssel fehlt: ${keyPath}`);
  console.error('Ohne Schlüssel kann kein signiertes Update erzeugt werden.');
  process.exit(1);
}

const env = { ...process.env };
if (!env.TAURI_SIGNING_PRIVATE_KEY) {
  env.TAURI_SIGNING_PRIVATE_KEY = readFileSync(keyPath, 'utf8').trim();
}
if (env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD === undefined) {
  env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD = '';
}

const tauriCli = resolve(root, 'node_modules', '@tauri-apps', 'cli', 'tauri.js');
if (!existsSync(tauriCli)) {
  console.error('Tauri-CLI nicht gefunden. Zuerst "bun install" ausführen.');
  process.exit(1);
}

const result = spawnSync(process.execPath, [tauriCli, 'build', ...process.argv.slice(2)], {
  cwd: root,
  stdio: 'inherit',
  env,
});
if (result.error) {
  console.error(`Build konnte nicht gestartet werden: ${result.error.message}`);
  process.exit(1);
}
if (result.status !== 0) {
  process.exit(result.status ?? 1);
}
