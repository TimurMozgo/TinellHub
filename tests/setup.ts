import { readFileSync } from 'node:fs';
import path from 'node:path';

// data.js рассчитан на браузер: даём ему window
const w = {} as Window & typeof globalThis;
(globalThis as unknown as { window: unknown }).window = w;
Object.assign(w, { addEventListener: () => undefined });
new Function('window', readFileSync(path.resolve('public/data.js'), 'utf8'))(w);
