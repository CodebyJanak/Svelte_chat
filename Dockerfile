FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
ARG DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build
ARG ORIGIN=http://localhost:3000
ENV DATABASE_URL=$DATABASE_URL
ENV ORIGIN=$ORIGIN
RUN BETTER_AUTH_SECRET=build-only-placeholder-not-a-production-secret npm run build

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=build /app/build ./build
COPY --from=build /app/server ./server
COPY --from=build /app/src ./src
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/drizzle.config.ts ./drizzle.config.ts

RUN addgroup -S connectly && adduser -S connectly -G connectly && chown -R connectly:connectly /app
USER connectly

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["npm", "run", "start"]
