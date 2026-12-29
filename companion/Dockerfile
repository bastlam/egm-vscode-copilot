# The companion's server: the relay and the phone's page. Build from this folder (see README.md).
FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY server/main.mjs server/relay.mjs server/files.mjs server/
COPY pwa pwa
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "server/main.mjs"]
