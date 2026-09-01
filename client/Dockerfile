FROM oven/bun:1.4.0-alpine AS build

WORKDIR /app

ARG VITE_APP_BASE_URL=/api
ENV VITE_APP_BASE_URL=$VITE_APP_BASE_URL

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --ignore-scripts

COPY . .
RUN bun run build

FROM nginx:1.29-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
