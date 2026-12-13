# FeedbackPro - Dockerfile for Coolify
# node:22-alpine (la version qui marche pour Next.js 16 pre-rendering)
FROM node:22-alpine

RUN apk add --no-cache git libc6-compat sqlite curl
RUN npm install -g bun

WORKDIR /app

# Téléchargement du code via tarball GitHub avec cache-bust basé sur
# le commit SHA. Coolify passe automatiquement SOURCE_COMMIT (git SHA)
# comme build arg — on l'utilise pour invalider le cache Docker à chaque
# nouveau commit. Si SOURCE_COMMIT n'est pas défini, le fallback est
# statique mais le changement régulier du Dockerfile bust le cache.
#
# IMPORTANT : Ne JAMAIS utiliser ADD <url> — Docker met en cache le
# layer ADD selon les en-têtes HTTP Cache-Control de GitHub (max-age=300),
# ce qui fait réutiliser le tarball d'un commit précédent même après
# un push. C'est ce qui causait le bug "ya pas de changement après le
# déploiement".
ARG SOURCE_COMMIT
ARG CACHEBUST=force-2026-12-14-v35-hotel-zai-config-fix
RUN echo "cachebust=$CACHEBUST source_commit=${SOURCE_COMMIT:-none}" && \
    find /app -mindepth 1 -delete 2>/dev/null || true && \
    curl -fsSL -H "Cache-Control: no-cache" "https://codeload.github.com/topmuch/feedbackpro/tar.gz/refs/heads/main" -o /tmp/code.tar.gz && \
    tar -xzf /tmp/code.tar.gz -C /app --strip-components=1 && rm /tmp/code.tar.gz && \
    echo "=== Code downloaded ===" && ls -la /app/scripts/ | head -20 && \
    echo "=== Latest commit ===" && git log --oneline -5 2>/dev/null || echo "no git log"

RUN bun install
RUN npx prisma generate

ENV NEXT_TELEMETRY_DISABLED=1
ENV DATABASE_URL=file:/app/data/feedbackpro.db
RUN bun run build

RUN cp -r node_modules/.prisma .next/standalone/node_modules/.prisma 2>/dev/null || true
RUN cp -r node_modules/@prisma .next/standalone/node_modules/@prisma 2>/dev/null || true
RUN cp -r public .next/standalone/public 2>/dev/null || true

RUN mkdir -p /app/data

EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
ENV DATABASE_URL=file:/app/data/feedbackpro.db

CMD sh -c "mkdir -p /app/data && export DATABASE_URL=file:/app/data/feedbackpro.db && echo '=== Prisma db push ===' && npx prisma db push --skip-generate --accept-data-loss 2>&1 && echo '=== Create admin ===' && node scripts/create-admin.cjs && echo '=== Seed communes ===' && node scripts/seed-communes-data.cjs && echo '=== Seed city demo ===' && node scripts/seed-city-demo.cjs && echo '=== Seed dieuppeul ===' && node scripts/seed-dieuppeul-demo.cjs && echo '=== Seed demo content ===' && node scripts/seed-demo-content.cjs && echo '=== Seed hotel ===' && node scripts/seed-hotel-demo.cjs && echo '=== Z_AI_CONFIG ===' && if [ -n \"$Z_AI_CONFIG\" ]; then printf '%s' \"$Z_AI_CONFIG\" > /etc/.z-ai-config && cp /etc/.z-ai-config /app/.z-ai-config && echo 'Config written to /etc + /app'; else echo 'Z_AI_CONFIG not set'; fi && echo '=== Starting server ===' && exec node .next/standalone/server.js"
