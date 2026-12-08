import { build } from '/vercel/sandbox/node_modules/esbuild/lib/main.js';
await build({
  entryPoints: ['src/chest3d.js'], bundle: true, minify: true, format: 'iife', globalName: 'HSRChest3D',
  target: ['chrome120'], outfile: '/data/sr/app/renderer/vendor/chest3d.js', legalComments: 'eof',
  banner: { js: '/* 3D-сундук лаунчера HSR Chest Overlay (z1kzak). Включает three.js — MIT License, © 2010-2025 three.js authors */' },
});
console.log('ok');
