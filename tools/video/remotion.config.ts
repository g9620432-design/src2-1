import { Config } from '@remotion/cli/config';

// TypeScript 7 в этой среде не имеет JS API — отдаём esbuild пустой tsconfig
const patch = (rules: any[]): void => {
  for (const r of rules || []) {
    if (r && r.use) for (const u of [].concat(r.use)) if (u && typeof u === 'object' && /esbuild/.test(String(u.loader))) u.options = { ...(u.options || {}), tsconfigRaw: { compilerOptions: { jsx: 'react-jsx' } } };
    if (r && r.oneOf) patch(r.oneOf);
    if (r && r.rules) patch(r.rules);
  }
};
Config.overrideWebpackConfig((c) => { patch((c.module && (c.module.rules as any[])) || []); return c; });
Config.setPublicDir('./public');
