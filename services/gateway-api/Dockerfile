FROM node:22-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev || npm install

COPY tsconfig.json ./
COPY src ./src
RUN npm run build

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:4000/health || exit 1

CMD ["node", "dist/server.js"]

