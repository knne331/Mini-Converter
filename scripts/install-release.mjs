import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

if (process.platform !== 'win32') {
  console.error('Die stille Installation ist nur unter Windows verfügbar.');
  process.exit(1);
}

const root = resolve(import.meta.dirname, '..');
const conf = JSON.parse(readFileSync(resolve(root, 'src-tauri', 'tauri.conf.json'), 'utf8'));
const installer = resolve(root, 'release', 'MiniConverter-Setup.exe');
if (!existsSync(installer)) {
  console.error('Kein Installer unter release/MiniConverter-Setup.exe gefunden. Zuerst "bun run package" ausführen.');
  process.exit(1);
}

const timeoutMs = 5 * 60 * 1000;
console.log(`Installiere ${conf.productName} ${conf.version} still ...`);
const result = spawnSync(installer, ['/S'], { stdio: 'inherit', windowsHide: true, timeout: timeoutMs });
if (result.error) {
  const reason = result.error.code === 'ETIMEDOUT'
    ? `Zeitüberschreitung nach ${timeoutMs / 60000} Minuten`
    : result.error.message;
  console.error(`Stille Installation fehlgeschlagen: ${reason}.`);
  process.exit(1);
}
if (result.status !== 0) {
  console.error(`Stille Installation fehlgeschlagen (Exit-Code ${result.status ?? result.signal}).`);
  process.exit(1);
}

const localAppData = process.env.LOCALAPPDATA;
const installedExe = localAppData ? join(localAppData, conf.productName, 'mini-converter.exe') : '';
if (!installedExe || !existsSync(installedExe)) {
  console.error(`Installierte App nicht gefunden: ${installedExe || '%LOCALAPPDATA%\\' + conf.productName}.`);
  process.exit(1);
}

console.log(`${conf.productName} ${conf.version} ist installiert.`);
