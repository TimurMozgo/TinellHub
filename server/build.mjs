import { build } from 'esbuild';
import { readFileSync } from 'node:fs';

// Собирает функцию hub в один файл. Правила из public/data.js вкладываются внутрь: сервер считает по тем же цифрам, что и сайт.
const data = readFileSync(new URL('../public/data.js', import.meta.url), 'utf8');
const outfile = 'supabase/functions/hub/index.ts';
await build({
  entryPoints: ['server/main.ts'],
  bundle: true,
  platform: 'neutral',
  format: 'esm',
  target: 'es2022',
  charset: 'utf8',
  external: ['npm:*'],
  alias: { '@': './src' },
  banner: { js: `// @ts-nocheck\n// Собрано командой npm run build:server, правьте исходники в server/ и src/services/\nconst window = globalThis;\n${data}` },
  outfile,
});
console.log(`Готово: ${outfile}`);
