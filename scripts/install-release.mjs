import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

if (process.platform !== 'win32') {
  console.error('Silent installation is only available on Windows.');
  process.exit(1);
}

const root = resolve(import.meta.dirname, '..');
const conf = JSON.parse(readFileSync(resolve(root, 'src-tauri', 'tauri.conf.json'), 'utf8'));
const installer = resolve(root, 'release', 'MiniConverter-Setup.exe');
if (!existsSync(installer)) {
  console.error('No installer found at release/MiniConverter-Setup.exe. Run "bun run package" first.');
  process.exit(1);
}

const timeoutMs = 5 * 60 * 1000;
console.log(`Installing ${conf.productName} ${conf.version} silently ...`);
const result = spawnSync(installer, ['/S'], { stdio: 'inherit', windowsHide: true, timeout: timeoutMs });
if (result.error) {
  const reason = result.error.code === 'ETIMEDOUT'
    ? `Timed out after ${timeoutMs / 60000} minutes`
    : result.error.message;
  console.error(`Silent installation failed: ${reason}.`);
  process.exit(1);
}
if (result.status !== 0) {
  console.error(`Silent installation failed (exit code ${result.status ?? result.signal}).`);
  process.exit(1);
}

const localAppData = process.env.LOCALAPPDATA;
const installedExe = localAppData ? join(localAppData, conf.productName, 'mini-converter.exe') : '';
if (!installedExe || !existsSync(installedExe)) {
  console.error(`Installed app not found: ${installedExe || '%LOCALAPPDATA%\\' + conf.productName}.`);
  process.exit(1);
}

console.log(`${conf.productName} ${conf.version} is installed.`);
