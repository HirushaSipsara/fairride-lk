FROM node:24-alpine
ENV NODE_ENV=production
# Pick up Alpine security fixes that are newer than the base image (busybox, ssl_client...).
RUN apk upgrade --no-cache
WORKDIR /app
COPY package.json package-lock.json ./
# npm is only needed to install; remove it (and its bundled tar) from the runtime image.
RUN npm ci --omit=dev && npm cache clean --force \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
COPY src ./src
USER node

HEALTHCHECK --interval=15s --timeout=3s --retries=3 CMD wget -qO- http://127.0.0.1:${PORT:-3000}/healthz || exit 1
CMD ["node", "src/server.js"]
