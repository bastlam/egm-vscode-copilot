// Starts the relay: [PORT=8080] [TRUST_PROXY=1] node server/main.mjs
import { fileURLToPath } from 'node:url';
import { readFiles } from './files.mjs';
import { createRelay } from './relay.mjs';

const port = Number(process.env.PORT) || 8080;
const relay = createRelay({
  trustProxy: process.env.TRUST_PROXY === '1',
  files: readFiles(fileURLToPath(new URL('../pwa', import.meta.url))),
});
relay.listen(port, () => console.log(`EGM Office companion: port ${port}`));
const stop = () => { relay.close(); relay.closeAllConnections(); };
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
