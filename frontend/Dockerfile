# Stage 1: Build React + TypeScript + Vite frontend with shared definitions
FROM node:22-alpine AS builder
WORKDIR /workspace

# Copy shared single-source-of-truth definitions first
COPY shared ./shared

# Install frontend dependencies
WORKDIR /workspace/frontend
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm ci --no-audit --no-fund || npm install --no-audit --no-fund

# Copy source and build production bundle
COPY frontend ./
ARG VITE_API_BASE_URL=/api/v1
ARG VITE_MEDIA_BASE_URL=/media
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
ENV VITE_MEDIA_BASE_URL=${VITE_MEDIA_BASE_URL}
RUN npm run build

# Stage 2: Lightweight Caddy 2 serving SPA + Media + proxying /api/* to Spring Boot
FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=builder /workspace/frontend/dist /srv/www
EXPOSE 80 443
