// 构建：esbuild 把 three + 源码打成 IIFE，并内联进 index.template.html，产出单文件自包含 HTML（可双击打开）
import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(root, 'src');
const outDir = path.join(root, 'dist');
const outFile = path.join(outDir, 'pelican-cinema.html');
const MARK = '/*__BUNDLE__*/';

const result = await build({
  entryPoints: [path.join(src, 'main.js')],
  bundle: true,
  format: 'iife',
  target: ['es2020'],
  minify: true,
  write: false,
  legalComments: 'inline',
  logLevel: 'warning',
});

let js = result.outputFiles[0].text;
// 内联脚本里不能出现会提前结束 <script> 的序列
js = js.replace(/<\/script/gi, '<\\/script');
if (js.includes('<!--')) js = js.replace(/<!--/g, '<\\x21--');

const tpl = await readFile(path.join(src, 'index.template.html'), 'utf8');
const i = tpl.indexOf(MARK);
if (i < 0) throw new Error('模板里找不到占位符 ' + MARK);
const html = tpl.slice(0, i) + js + tpl.slice(i + MARK.length);

await mkdir(outDir, { recursive: true });
await writeFile(outFile, html, 'utf8');
console.log(`built ${path.relative(root, outFile)}  ${(html.length / 1024).toFixed(0)} KB  (js ${(js.length / 1024).toFixed(0)} KB)`);
