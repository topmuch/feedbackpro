# FeedbackPro - Dockerfile for Coolify
# node:22-alpine (la version qui marche pour Next.js 16 pre-rendering)
FROM node:22-alpine

RUN apk add --no-cache git libc6-compat sqlite curl
RUN npm install -g bun

WORKDIR /app

# Téléchargement du code via tarball GitHub avec cache-bust explicite.
# On n'utilise PAS `ADD <url>` : Docker met en cache le layer ADD selon
# les en-têtes HTTP de GitHub/codeload (Cache-Control: max-age=300), ce
# qui fait réutiliser le tarball d'un commit précédent même après un push.
# Avec RUN curl + ARG CACHEBUST référencé dans la commande, le cache key
# change à chaque valeur de CACHEBUST → re-téléchargement forcé du
# tarball = toujours le dernier commit de main.
ARG CACHEBUST=99
RUN echo "cachebust=$CACHEBUST" && \
    curl -fsSL "https://codeload.github.com/topmuch/feedbackpro/tar.gz/refs/heads/main" -o /tmp/code.tar.gz && \
    tar -xzf /tmp/code.tar.gz -C /app --strip-components=1 && rm /tmp/code.tar.gz && \
    echo "build-v99-businesses-district-contains-radius-5km" && git log --oneline -1 2>/dev/null || echo "no git log"

RUN bun install
RUN npx prisma generate

ENV NEXT_TELEMETRY_DISABLED=1
ENV DATABASE_URL=file:/app/data/feedbackpro.db
RUN bun run build

RUN cp -r node_modules/.prisma .next/standalone/node_modules/.prisma 2>/dev/null || true
RUN cp -r node_modules/@prisma .next/standalone/node_modules/@prisma 2>/dev/null || true

RUN mkdir -p /app/data

EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
ENV DATABASE_URL=file:/app/data/feedbackpro.db

CMD sh -c "mkdir -p /app/data && export DATABASE_URL=file:/app/data/feedbackpro.db && npx prisma db push --skip-generate 2>/dev/null || true && node scripts/create-admin.cjs && node scripts/seed-communes-data.cjs && node scripts/seed-city-demo.cjs && node scripts/seed-dieuppeul-demo.cjs && node scripts/seed-demo-content.cjs && if [ -n \"$Z_AI_CONFIG\" ]; then echo \"$Z_AI_CONFIG\" > /etc/.z-ai-config; fi && exec node .next/standalone/server.js"
