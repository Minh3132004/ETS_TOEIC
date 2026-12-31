# Lightweight runtime-only Dockerfile (uses CI-built Vite dist in prebuilt/dist/)
FROM caddy:2-alpine
COPY infra/caddy/Caddyfile /etc/caddy/Caddyfile
COPY prebuilt/dist /srv/www
EXPOSE 80 443
