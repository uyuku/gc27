# GC27, full-stack edition (Mode B). Build and run it with docker compose; see README.md.
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build:fullstack

# The server uses only what ships with Node, so the final image has no node_modules.
FROM node:24-bookworm-slim
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 GC27_DATA_DIR=/data
WORKDIR /app
COPY --from=build /app/package.json /app/server.mjs ./
COPY --from=build /app/server ./server
COPY --from=build /app/scripts/admin.mjs ./scripts/admin.mjs
COPY --from=build /app/src/data ./src/data
COPY --from=build /app/dist-fullstack ./dist-fullstack
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.PORT + '/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server.mjs"]
