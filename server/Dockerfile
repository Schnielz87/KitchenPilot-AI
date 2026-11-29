# KitchenPilot AI Server – Container (Node 22, SQLite-Datei im Volume /data)
FROM node:22-alpine
WORKDIR /app
COPY dist ./dist
RUN npm init -y >/dev/null && npm pkg set type=module && npm install --omit=dev --no-audit --no-fund fastify @fastify/cors @fastify/rate-limit nodemailer @anthropic-ai/sdk openai zod @noble/hashes @noble/ed25519
ENV NODE_ENV=production DB_PATH=/data/kitchenpilot.db PORT=8787
VOLUME ["/data"]
EXPOSE 8787
USER node
CMD ["node", "dist/server.mjs"]
