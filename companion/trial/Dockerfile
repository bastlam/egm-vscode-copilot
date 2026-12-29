# The trial server alone (see README.md). Not the companion's image.
FROM node:22-alpine
COPY server.mjs /server.mjs
USER node
EXPOSE 8080
CMD ["node", "/server.mjs"]
