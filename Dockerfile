FROM node:24-slim AS web
WORKDIR /web
COPY web/package*.json ./
RUN npm install
COPY web .
RUN npm run build

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
COPY server/package*.json ./
RUN npm install --omit=dev
COPY server/src ./src
COPY --from=web /web/dist ./public
USER node
EXPOSE 3000
CMD ["node", "src/index.js"]
