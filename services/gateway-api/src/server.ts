import http from 'node:http';
import { createApp } from './app.js';
import { config } from './config.js';
import { wsHub } from './services/wsHub.js';

const app = createApp();
const server = http.createServer(app);
wsHub.attach(server);

server.listen(config.port, () => {
  console.log(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: 'info',
      service: 'brg-gateway-api',
      message: `Listening on port ${config.port}`,
      environment: config.nodeEnv,
    }),
  );
});

