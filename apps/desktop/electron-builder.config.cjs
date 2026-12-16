// Instalatory VerseOn. Kanał z VERSEON_CHANNEL: staging (domyślnie) albo production.
// Bez płatnych podpisów systemowych (§25.2): Windows bez certyfikatu, macOS podpis ad-hoc.
const channel = process.env.VERSEON_CHANNEL || 'staging';
if (!['staging', 'production'].includes(channel)) throw new Error(`Nieznany kanał: ${channel}`);
const prod = channel === 'production';
const productName = prod ? 'VerseOn' : 'VerseOn Test';

module.exports = {
  appId: prod ? 'app.verseon.desktop' : 'app.verseon.desktop.staging',
  productName,
  executableName: prod ? 'verseon' : 'verseon-test',
  artifactName: `VerseOn${prod ? '' : '-Test'}-\${version}-\${os}-\${arch}.\${ext}`,
  copyright: 'VerseOn',
  directories: {output: 'release', buildResources: 'build'},
  files: ['dist/**', 'package.json'],
  asar: true,
  electronLanguages: ['pl', 'en-US', 'uk'],
  publish: null,
  generateUpdatesFilesForAllChannels: false,
  extraMetadata: {main: 'dist/main.cjs', name: prod ? 'verseon' : 'verseon-test'},
  win: {target: [{target: 'nsis', arch: ['x64', 'arm64']}]},
  nsis: {oneClick: false, perMachine: false, allowToChangeInstallationDirectory: true, deleteAppDataOnUninstall: false, shortcutName: productName},
  mac: {target: [{target: 'dmg', arch: ['x64', 'arm64']}, {target: 'zip', arch: ['x64', 'arm64']}], identity: '-', category: 'public.app-category.productivity', hardenedRuntime: false},
  linux: {target: [{target: 'AppImage', arch: ['x64']}, {target: 'deb', arch: ['x64']}], category: 'Office', maintainer: 'VerseOn', synopsis: 'Prezentacje podczas nabożeństw'},
};
