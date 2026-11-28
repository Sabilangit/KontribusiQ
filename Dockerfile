FROM node:22-slim

WORKDIR /app
COPY --chown=node:node package*.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY --chown=node:node . .

ENV NODE_ENV=production
USER node
CMD ["npm", "start"]
