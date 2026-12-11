# --- Build frontend (Vite + Svelte) ---
FROM node:22-slim AS frontend
WORKDIR /app
COPY package*.json ./
COPY frontend/package.json frontend/package.json
RUN npm ci --ignore-scripts
COPY frontend frontend
RUN npm run build

# --- Runtime: Express API + hasil build frontend ---
FROM node:22-slim

WORKDIR /app
COPY --chown=node:node package*.json ./
COPY --chown=node:node frontend/package.json frontend/package.json
RUN npm ci --omit=dev --ignore-scripts
COPY --chown=node:node lib lib
COPY --chown=node:node routes routes
COPY --chown=node:node server.js ./
COPY --chown=node:node --from=frontend /app/frontend/dist frontend/dist

ENV NODE_ENV=production
EXPOSE 3000
USER node
CMD ["node", "server.js"]
