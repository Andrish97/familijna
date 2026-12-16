// Ścieżka pliku wykonywalnego z electron-builder --dir dla bieżącego systemu (smoke spakowanej aplikacji).
import {existsSync, readdirSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const release = join(dirname(dirname(fileURLToPath(import.meta.url))), 'release');
const prod = process.env.VERSEON_CHANNEL === 'production';
const product = prod ? 'VerseOn' : 'VerseOn Test';
const exe = prod ? 'verseon' : 'verseon-test';
// Katalogi electron-builder: <os>-unpacked dla x64, <os>-arm64-unpacked dla arm64; macOS: mac i mac-arm64.
const arm = process.arch === 'arm64' ? '-arm64' : '';
const present = existsSync(release) ? readdirSync(release) : [];
let path;
if (process.platform === 'win32') path = join(release, `win${arm}-unpacked`, `${exe}.exe`);
else if (process.platform === 'darwin') path = join(release, `mac${arm}`, `${product}.app`, 'Contents', 'MacOS', product);
else path = join(release, `linux${arm}-unpacked`, exe);
if (!existsSync(path)) throw new Error(`Brak spakowanej aplikacji: ${path}; w release: ${present.join(', ')}`);
process.stdout.write(path);
