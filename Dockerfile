FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8088 PIXSTATUS_HOMELAB=/homelab/homelab.json
COPY package.json LICENSE ./
COPY server ./server
COPY --from=build /app/dist ./dist
USER node
EXPOSE 8088
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:8088/healthz || exit 1
CMD ["node", "server/main.ts"]
