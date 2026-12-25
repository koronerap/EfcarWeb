// Lets the developer panel write single values back to src/data/*.json.
import { readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';

// Changes one existing value and keeps everything else in the file as it is on disk.
export function setValue(root, path, value) {
  const keys = [...path];
  const last = keys.pop();
  const parent = keys.reduce((node, key) => (node && Object.hasOwn(node, key) ? node[key] : undefined), root);
  if (!parent || !Object.hasOwn(parent, last) || typeof parent[last] !== typeof value) throw new Error('Unknown value');
  parent[last] = value;
}

export function dataFiles(directory) {
  const ownWrites = new Map();
  let queue = Promise.resolve();

  async function save({ file, path, value }) {
    if (!/^[a-z]+$/.test(file)) throw new Error('Unknown file');
    const target = join(directory, `${file}.json`);
    const data = JSON.parse(await readFile(target, 'utf8'));
    setValue(data, path, value);
    const text = `${JSON.stringify(data, null, 2)}\n`;
    ownWrites.set(`${file}.json`, text);
    await writeFile(target, text);
  }

  return {
    name: 'data-files',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__data', (request, response) => {
        // Only the game page itself may write.
        const sameOrigin = request.headers.origin === `http://${request.headers.host}`;
        if (request.method !== 'POST' || !sameOrigin) {
          response.writeHead(403).end();
          return;
        }
        let body = '';
        request.on('data', (chunk) => (body += chunk));
        request.on('end', () => {
          queue = queue
            .then(() => save(JSON.parse(body)))
            .then(() => response.writeHead(204).end())
            .catch((error) => response.writeHead(400).end(error.message));
        });
      });
    },
    // Panel writes are already live in the page. Edits made by hand reload it.
    async handleHotUpdate({ file, read }) {
      const own = ownWrites.get(basename(file));
      if (own && (await read()) === own) return [];
    },
  };
}
