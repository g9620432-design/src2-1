// Сборка Windows-версии: node build.js
const { packager } = require('@electron/packager');
const path = require('path');
(async () => {
  const out = await packager({
    dir: __dirname,
    out: path.join(__dirname, '..', 'dist'),
    overwrite: true,
    platform: 'win32',
    arch: 'x64',
    electronVersion: require('electron/package.json').version,
    executableName: 'HSR Chest Overlay',
    name: 'HSR Chest Overlay',
    appVersion: require('./package.json').version,
    icon: path.join(__dirname, 'assets', 'icon.ico'),
    asar: false,
    prune: true,
    appCopyright: '© 2026 z1kzak',
    win32metadata: {
      CompanyName: 'z1kzak',
      FileDescription: 'HSR Chest Overlay — карта сундуков Honkai: Star Rail (автор z1kzak)',
      ProductName: 'HSR Chest Overlay',
      InternalName: 'HSR Chest Overlay',
      OriginalFilename: 'HSR Chest Overlay.exe',
      'requested-execution-level': 'asInvoker',
    },
    ignore: [
      /^\/test($|\/)/, /^\/package-lock\.json$/, /^\/build\.js$/, /^\/\.git/, /\.md$/i, /\.map$/,
      /^\/node_modules\/koffi\/(src|doc|vendor|lib)($|\/)/,
      /^\/node_modules\/koffi\/build\/koffi\/(?!win32_x64)/,
      /^\/node_modules\/koffi\/build\/koffi\/win32_x64\/koffi\.(exp|lib)$/,
    ],
  });
  console.log('OUT', out);
})().catch(e => { console.error(e); process.exit(1); });
