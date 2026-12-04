FROM node:20-alpine
WORKDIR /app
COPY --chown=node:node package.json ./
COPY --chown=node:node src ./src
COPY --chown=node:node public ./public
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 AUDIT_LOG_PATH=/app/data/audit.jsonl
EXPOSE 3000
CMD ["node", "src/server.js"]
