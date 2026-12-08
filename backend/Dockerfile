# Chopwise API
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
# Install dependencies (incl. the Prisma CLI, needed for `migrate deploy` at start-up)
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --include=dev && npm cache clean --force
COPY src ./src
RUN mkdir -p uploads && chown -R node:node /app
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -qO- http://127.0.0.1:4000/api/v1/health || exit 1
# Apply pending migrations, then start. Never seeds.
CMD ["sh", "-c", "npx prisma migrate deploy && node src/server.js"]
