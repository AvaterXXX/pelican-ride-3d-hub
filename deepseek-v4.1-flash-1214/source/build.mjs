/**
 * PELICAN · GOLDEN COAST — build script
 * Bundles src/main.js (with Three.js) and inlines everything, including the subset
 * of display fonts, into a single self-contained dist/index.html.
 */
import { build } from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const src = (p) => path.join(root, 'src', p);
const distDir = path.join(root, 'dist');
const nm = (p) => path.join(root, 'node_modules', p);

const FONT_DEFS = [
  // Cormorant Garamond — display serif
  { family: 'Cormorant Garamond', weight: '500', style: 'normal', file: '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-500-normal.woff2' },
  { family: 'Cormorant Garamond', weight: '600', style: 'normal', file: '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff2' },
  { family: 'Cormorant Garamond', weight: '700', style: 'normal', file: '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-700-normal.woff2' },
  { family: 'Cormorant Garamond', weight: '500', style: 'italic', file: '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-500-italic.woff2' },
  { family: 'Cormorant Garamond', weight: '600', style: 'italic', file: '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-italic.woff2' },
  // Manrope — interface
  { family: 'Manrope', weight: '400', style: 'normal', file: '@fontsource/manrope/files/manrope-latin-400-normal.woff2' },
  { family: 'Manrope', weight: '500', style: 'normal', file: '@fontsource/manrope/files/manrope-latin-500-normal.woff2' },
  { family: 'Manrope', weight: '600', style: 'normal', file: '@fontsource/manrope/files/manrope-latin-600-normal.woff2' },
  { family: 'Manrope', weight: '700', style: 'normal', file: '@fontsource/manrope/files/manrope-latin-700-normal.woff2' },
  { family: 'Manrope', weight: '800', style: 'normal', file: '@fontsource/manrope/files/manrope-latin-800-normal.woff2' },
  // JetBrains Mono — telemetry
  { family: 'JetBrains Mono', weight: '500', style: 'normal', file: '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff2' },
  { family: 'JetBrains Mono', weight: '600', style: 'normal', file: '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-600-normal.woff2' },
];

async function buildFontCss() {
  const parts = [];
  for (const f of FONT_DEFS) {
    const buf = await fs.readFile(nm(f.file));
    const b64 = buf.toString('base64');
    parts.push(
      `@font-face{font-family:"${f.family}";font-style:${f.style};font-weight:${f.weight};font-display:swap;src:url(data:font/woff2;base64,${b64}) format("woff2");}`,
    );
  }
  return parts.join('\n');
}

async function main() {
  await fs.mkdir(distDir, { recursive: true });
  const fontCss = await buildFontCss();
  const rawCss = await fs.readFile(src('styles.css'), 'utf8');
  const css = `${fontCss}\n${rawCss}`;

  const jsResult = await build({
    entryPoints: [src('main.js')],
    bundle: true,
    format: 'iife',
    minify: !process.env.NO_MINIFY,
    target: ['chrome100', 'safari15.4', 'firefox100'],
    write: false,
    legalComments: 'none',
    logLevel: 'warning',
  });
  let js = jsResult.outputFiles[0].text;
  js = js.replace(/<\/script/gi, '<\\/script');

  let html = await fs.readFile(src('index.html'), 'utf8');
  const cssLink = '  <link rel="stylesheet" href="./styles.css" />';
  const scriptTag = '  <script type="module" src="./main.js"></script>';
  if (!html.includes(cssLink)) throw new Error('styles link placeholder not found in index.html');
  if (!html.includes(scriptTag)) throw new Error('script placeholder not found in index.html');
  // Use function replacers: the JS bundle contains "$&"-like sequences that a
  // string replacement would interpret as "insert the matched script tag".
  html = html.replace(cssLink, () => `  <style>\n${css}\n  </style>`);
  html = html.replace(scriptTag, () => `  <script>\n${js}\n  </script>`);

  const outFile = path.join(distDir, 'index.html');
  await fs.writeFile(outFile, html, 'utf8');
  const kb = (Buffer.byteLength(html) / 1024).toFixed(0);
  console.log(`Built dist/index.html — ${kb} KB (single file, runs offline, no external requests)`);
  console.log(`JS ${(Buffer.byteLength(js) / 1024).toFixed(0)} KB · CSS+fonts ${(Buffer.byteLength(css) / 1024).toFixed(0)} KB`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
