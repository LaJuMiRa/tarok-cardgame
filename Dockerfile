FROM node:22-slim
RUN corepack enable
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile && pnpm --filter @tarok/web build
ENV PORT=8080
EXPOSE 8080
CMD ["pnpm", "--filter", "@tarok/server", "start"]
