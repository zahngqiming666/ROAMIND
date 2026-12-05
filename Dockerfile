FROM node:24.22.0-bookworm-slim
WORKDIR /app
COPY --chown=node:node server ./server
COPY --chown=node:node operations/desk.js operations/support.js operations/project-cover.js ./operations/
COPY --chown=node:node operations/ui ./operations/ui
COPY --chown=node:node web ./web
COPY --chown=node:node mobile-review/ai-journey-model.js ./mobile-review/
COPY --chown=node:node public ./public
COPY --chown=node:node drizzle ./drizzle
COPY --chown=node:node scripts/backup.mjs scripts/bootstrap-staff.mjs scripts/sync-offline-assets.mjs scripts/public-shell-revisions.mjs ./scripts/
COPY --chown=node:node package.json ./
RUN mkdir -p /app/work && chown node:node /app/work
USER node
ENV PORT=4317 DATABASE_PATH=/app/work/youxin.sqlite
EXPOSE 4317
VOLUME ["/app/work"]
CMD ["node","server/local.mjs","--production"]
