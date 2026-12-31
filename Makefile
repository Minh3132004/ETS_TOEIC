# ==============================================================================
# ETS TOEIC Studio — Unified Dev, Test & Production Helper Commands
# ==============================================================================
COMPOSE_DEV := docker compose --project-directory . -f infra/docker/compose.base.yml -f infra/docker/compose.dev.yml
COMPOSE_PROD := docker compose --project-directory . -f infra/docker/compose.base.yml -f infra/docker/compose.prod.yml

.PHONY: help dev down logs backend-test frontend-build frontend-lint frontend-test test build prod-up prod-rollback

help:
	@echo "ETS TOEIC Studio — Available targets:"
	@echo "  make dev            Start full local stack (PostgreSQL + Backend + Caddy)"
	@echo "  make down           Stop local stack"
	@echo "  make logs           Tail backend & caddy logs"
	@echo "  make test           Run all backend (Maven) and frontend (Vitest) tests"
	@echo "  make build          Build production backend JAR & frontend bundle"
	@echo "  make prod-up        Pull & start GHCR production stack (requires IMAGE_TAG)"
	@echo "  make prod-rollback  Roll back production stack to TAG=<previous_sha_tag>"

dev:
	$(COMPOSE_DEV) up -d --build

down:
	$(COMPOSE_DEV) down

logs:
	$(COMPOSE_DEV) logs -f --tail=100 backend caddy

backend-test:
	cd backend && mvn -B clean test

frontend-lint:
	cd frontend && npm run lint

frontend-test:
	cd frontend && npm run test

frontend-build:
	cd frontend && npm run build

test: backend-test frontend-test

build:
	cd backend && mvn -B clean package
	cd frontend && npm run build

prod-up:
	$(COMPOSE_PROD) pull
	$(COMPOSE_PROD) up -d

prod-rollback:
	@test -n "$(TAG)" || (echo "Usage: make prod-rollback TAG=sha-xxxxxxx" && exit 1)
	IMAGE_TAG=$(TAG) $(COMPOSE_PROD) pull
	IMAGE_TAG=$(TAG) $(COMPOSE_PROD) up -d
