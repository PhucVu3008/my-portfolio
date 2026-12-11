#!/usr/bin/env node
// Bundles keyboard/mount.tsx (the adapted 3d-portfolio scene) into vendor/keyboard/.
// @chibi3d/runtime hardcodes FONT_URL = "/fonts/...", a root-absolute path that misses this site's
// /my-portfolio/ subpath, so the build rewrites it to a URL relative to the bundle.
import { build } from 'esbuild';
import { readFile, rm } from 'node:fs/promises';

const FONT_URL = '"/fonts/helvetiker_regular.typeface.json"';
const fontUrlRelativeToBundle = 'new URL("../../assets/fonts/helvetiker_regular.typeface.json", import.meta.url).href';

const rewriteChibiFontUrl = {
  name: 'rewrite-chibi-font-url',
  setup(b) {
    b.onLoad({ filter: /@chibi3d[\\/]runtime[\\/]dist[\\/].*\.js$/ }, async ({ path }) => {
      const source = await readFile(path, 'utf8');
      return { contents: source.split(FONT_URL).join(fontUrlRelativeToBundle), loader: 'js' };
    });
  },
};

await rm('vendor/keyboard', { recursive: true, force: true });
const result = await build({
  entryPoints: ['keyboard/mount.tsx'],
  bundle: true, splitting: true, format: 'esm', minify: true, target: 'es2022',
  jsx: 'automatic', legalComments: 'inline', metafile: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  outdir: 'vendor/keyboard', entryNames: '[name]', chunkNames: 'chunk-[hash]',
  plugins: [rewriteChibiFontUrl],
});
const outputs = Object.keys(result.metafile.outputs).filter(out => out.endsWith('.js'));
const mount = outputs.find(out => out.endsWith('mount.js'));
const unrewritten = (await Promise.all(outputs.map(out => readFile(out, 'utf8')))).some(code => code.includes(FONT_URL));
if (!mount || unrewritten) {
  console.error(`keyboard build: ${!mount ? 'mount.js missing' : `${FONT_URL} survived the rewrite; check @chibi3d/runtime`}`);
  process.exit(1);
}
console.log(`vendor/keyboard/mount.js ${(result.metafile.outputs[mount].bytes / 1024).toFixed(0)}KB`);
