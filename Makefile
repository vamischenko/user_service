.PHONY: help install dev build lint test db-up db-down migrate seed up down

help:
	@echo "Targets:"
	@echo "  install   - npm ci"
	@echo "  dev       - run dev server"
	@echo "  build     - build TypeScript"
	@echo "  lint      - eslint"
	@echo "  test      - run tests (testcontainers)"
	@echo "  db-up     - start postgres (docker compose)"
	@echo "  db-down   - stop postgres (docker compose)"
	@echo "  migrate   - prisma migrate dev"
	@echo "  seed      - seed initial admin"
	@echo "  up        - docker compose up --build"
	@echo "  down      - docker compose down"

install:
	npm ci

dev:
	npm run dev

build:
	npm run build

lint:
	npm run lint

test:
	npm test

db-up:
	docker compose up -d db

db-down:
	docker compose down db

migrate:
	npm run prisma:migrate

seed:
	npm run db:seed

up:
	docker compose up --build

down:
	docker compose down

