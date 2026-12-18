// Składanie procesu głównego i preloadu oraz kopiowanie interfejsu web do dist/web.
// Kanał z VERSEON_CHANNEL (staging domyślnie) jest wpisywany na stałe w paczkę.
import {build} from 'esbuild';
import {cpSync, existsSync, rmSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const channel = process.env.VERSEON_CHANNEL || 'staging';
if (!['staging', 'production'].includes(channel)) throw new Error(`Nieznany kanał: ${channel}`);
const web = join(root, '..', 'web', 'dist');
if (!existsSync(join(web, 'index.html'))) throw new Error('Brak apps/web/dist. Najpierw npm run build:web');

const dist = join(root, 'dist');
rmSync(dist, {recursive: true, force: true});
// ws ma opcjonalne przyspieszacze w kodzie natywnym; bez nich działa w czystym JS, więc nie trafiają do paczki.
const common = {bundle: true, platform: 'node', format: 'cjs', target: 'node22', external: ['electron', 'bufferutil', 'utf-8-validate'], logLevel: 'warning',
  define: {__VERSEON_CHANNEL__: JSON.stringify(channel)}};
await build({...common, entryPoints: [join(root, 'src/main.ts')], outfile: join(dist, 'main.cjs')});
await build({...common, entryPoints: [join(root, 'src/preload.ts')], outfile: join(dist, 'preload.cjs')});
cpSync(web, join(dist, 'web'), {recursive: true});
writeFileSync(join(dist, 'channel.json'), JSON.stringify({channel}) + '\n');
console.log(`VO OK desktop ${channel}`);
