// быстрые контрольные кадры: node stills.mjs 60 118 ...
import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition } from '@remotion/renderer';
import path from 'path';
const here = path.dirname(new URL(import.meta.url).pathname);
const serveUrl = await bundle({ entryPoint: path.join(here, 'src/index.ts'), publicDir: path.join(here, 'public'), webpackOverride: (c) => { const fix = (rs) => { for (const r of rs || []) { if (r && r.use) for (const u of [].concat(r.use)) if (u && typeof u === 'object' && /esbuild/.test(String(u.loader))) u.options = { ...(u.options || {}), tsconfigRaw: { compilerOptions: { jsx: 'react-jsx' } } }; if (r && r.oneOf) fix(r.oneOf); } }; fix(c.module.rules); return c; } });
const composition = await selectComposition({ serveUrl, id: 'Guide' });
for (const a of process.argv.slice(2)) {
  const frame = +a;
  await renderStill({ composition, serveUrl, output: `/tmp/v/s-${String(frame).padStart(4, '0')}.png`, frame });
  console.log('ok', frame);
}
process.exit(0);
