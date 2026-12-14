FROM node:22-alpine AS base
RUN apk add --no-cache openssl
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS build
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci
COPY . .
RUN npm run build

FROM base AS runner
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build --chown=node:node /app/.next ./.next
COPY next.config.mjs tsconfig.json ./
COPY public ./public
COPY messages ./messages
COPY src/lib ./src/lib
COPY src/i18n ./src/i18n
COPY scripts ./scripts
COPY --chmod=755 docker/entrypoint.sh ./entrypoint.sh
USER node
EXPOSE 3003
ENTRYPOINT ["./entrypoint.sh"]
