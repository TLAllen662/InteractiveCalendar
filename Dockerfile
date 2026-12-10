FROM node:24-alpine AS build

WORKDIR /app
COPY interactive-calendar/package.json interactive-calendar/package-lock.json ./
RUN npm ci

COPY interactive-calendar/index.html interactive-calendar/vite.config.js ./
COPY interactive-calendar/public ./public
COPY interactive-calendar/src ./src
ARG VITE_GOOGLE_CLIENT_ID
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.28-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
