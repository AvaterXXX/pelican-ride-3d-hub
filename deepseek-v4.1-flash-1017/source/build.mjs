import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(root, 'dist');
mkdirSync(outDir, { recursive: true });

const result = await build({
  entryPoints: [resolve(root, 'src/main.js')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  write: false,
  legalComments: 'none',
  define: { 'process.env.NODE_ENV': '"production"' },
});

const js = result.outputFiles[0].text.replace(/<\/script>/g, '<\\/script>');
const tpl = readFileSync(resolve(root, 'src/index.html'), 'utf8');
const html = tpl.replace('/*__APP__*/', () => js);
writeFileSync(resolve(outDir, 'pelican-ride.html'), html, 'utf8');
writeFileSync(resolve(outDir, 'bundle.js'), js, 'utf8');
console.log('built', (html.length / 1024).toFixed(0) + 'KB');
