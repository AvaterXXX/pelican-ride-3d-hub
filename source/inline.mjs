import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const js = readFileSync(resolve(root, 'dist/bundle.js'), 'utf8').replace(/<\/script>/g, '<\\/script>');
const tpl = readFileSync(resolve(root, 'src/index.html'), 'utf8');
const html = tpl.replace('/*__APP__*/', () => js);
writeFileSync(resolve(root, 'dist/pelican-ride.html'), html, 'utf8');
console.log('wrote dist/pelican-ride.html', (html.length / 1024).toFixed(0) + 'KB');
