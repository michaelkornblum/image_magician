FROM node:20-bullseye AS client
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client .
RUN npm run build

FROM node:20-bullseye
RUN apt-get update && apt-get install -y imagemagick && rm -rf /var/lib/apt/lists/*
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci --omit=dev
COPY server .
COPY --from=client /app/client/dist ./public
EXPOSE 4000
CMD ["node", "index.js"]
