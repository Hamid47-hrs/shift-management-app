ARG NODE_IMAGE=public.ecr.aws/docker/library/node:24.18.1-bookworm-slim

FROM ${NODE_IMAGE} AS dependencies
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-fund --no-audit
ARG DEBIAN_MIRROR=http://deb.debian.org
RUN sed -i "s|http://deb.debian.org|${DEBIAN_MIRROR}|g" /etc/apt/sources.list.d/debian.sources \
    && apt-get update \
    && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*

FROM dependencies AS build
COPY . .
RUN mkdir -p public && NEXT_OUTPUT_MODE=standalone npm run build

FROM dependencies AS database-tools
RUN node node_modules/@prisma/engines/scripts/postinstall.js \
    && test -n "$(find node_modules/@prisma/engines -maxdepth 1 -type f -name 'schema-engine-*' -print -quit)"
COPY prisma.config.ts ./
COPY tsconfig.json ./
COPY prisma ./prisma
COPY src ./src
RUN install -d -o node -g node src/generated
USER node
CMD ["npm", "run", "db:migrate:deploy"]

FROM ${NODE_IMAGE} AS app
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3001 \
    HOSTNAME=0.0.0.0
RUN install -d -o node -g node .next
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3001
CMD ["node", "server.js"]
