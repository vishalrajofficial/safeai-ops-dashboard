import { cp, mkdir, writeFile } from 'node:fs/promises';
import { loadUsage } from './lib/usage.js';

const dist = new URL('./dist/', import.meta.url);
await cp(new URL('./public/', import.meta.url), dist, { recursive: true });
await mkdir(new URL('api/', dist), { recursive: true });
await writeFile(new URL('api/usage.json', dist), JSON.stringify(await loadUsage()));
console.log('GitHub Pages site built in dist/');
