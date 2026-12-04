import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { loadUsage } from './lib/usage.js';

const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/index.html', ['index.html', 'text/html']],
  ['/styles.css', ['styles.css', 'text/css']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/metrics.js', ['metrics.js', 'text/javascript']],
]);
const snapshot = JSON.stringify(await loadUsage());

const server = createServer(async (request, response) => {
  const reply = (status, type, body, extra) => {
    response.writeHead(status, { 'Content-Type': type + '; charset=utf-8', ...extra });
    response.end(request.method === 'HEAD' ? undefined : body);
  };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return reply(405, 'text/plain', 'Method not allowed', { Allow: 'GET, HEAD' });
  }
  const path = request.url.split('?')[0];
  if (path === '/api/usage.json') return reply(200, 'application/json', snapshot);
  const asset = assets.get(path);
  if (!asset) return reply(404, 'text/plain', 'Not found');
  try {
    reply(200, asset[1], await readFile(new URL('./public/' + asset[0], import.meta.url)));
  } catch (error) {
    console.error(error);
    reply(500, 'text/plain', 'Unable to serve the page');
  }
});

const port = Number(process.env.PORT ?? 3000);
server.listen(port, '127.0.0.1', () => {
  console.log('Dashboard: http://127.0.0.1:' + server.address().port);
});
