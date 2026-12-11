FROM node:20-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS deps
COPY package*.json ./
COPY prisma ./prisma
RUN npm ci

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# 🔑 Заглушки ТОЛЬКО для сборки (env.ts бросает исключение при импорте без них)
# В runtime docker-compose передаст настоящие значения через environment:
ENV DATABASE_URL="postgresql://postgres:postgres@localhost:5432/bank_dashboard?schema=public"
ENV BITRIX_WEBHOOK_URL="https://build-placeholder.local/rest/1/token/"
ENV NEXTAUTH_SECRET="build-time-placeholder-secret-not-used-in-runtime"

RUN npx prisma generate && npm run build

FROM base AS runner
ENV NODE_ENV=production
COPY --from=build /app ./
EXPOSE 3000
CMD ["npm", "run", "start"]