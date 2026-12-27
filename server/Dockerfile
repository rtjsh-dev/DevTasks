# Build from the repository root: docker build -f server/Dockerfile -t devtasks-api .
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci -w server --include-workspace-root
COPY server server
RUN npm run build -w server && npm prune -w server --omit=dev

FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app/server
COPY --from=build /app/node_modules /app/node_modules
COPY --from=build /app/server/package.json ./
COPY --from=build /app/server/dist dist
USER node
EXPOSE 4000
CMD ["node", "dist/index.js"]
