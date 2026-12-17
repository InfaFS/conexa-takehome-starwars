.DEFAULT_GOAL := help
COMPOSE := docker compose
TEST_COMPOSE := $(COMPOSE) --profile test

.PHONY: help setup up down restart logs ps clean dev test test-unit test-e2e test-cov db-test-up db-test-down lint format build psql openapi

help: ## Lista los comandos disponibles
	@grep -E '^[a-zA-Z0-9_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2}'

.env:
	@cp .env.example .env
	@echo "Se creó .env a partir de .env.example"

setup: .env ## Crea el .env e instala las dependencias locales
	npm ci

# ---------- Entorno completo en Docker ----------

up: .env ## Levanta API + Postgres + Adminer (http://localhost:3000/docs)
	$(COMPOSE) up -d --build --wait api
	$(COMPOSE) up -d adminer
	@echo ""
	@echo "  API:     http://localhost:3000"
	@echo "  Swagger: http://localhost:3000/docs"
	@echo "  Adminer: http://localhost:8080  (servidor: db)"

down: ## Baja todos los contenedores (conserva los datos)
	$(TEST_COMPOSE) down

restart: down up ## Reinicia el entorno

logs: ## Muestra los logs de la API
	$(COMPOSE) logs -f api

ps: ## Estado de los contenedores
	$(TEST_COMPOSE) ps

clean: ## Baja todo y borra los datos (volúmenes)
	$(TEST_COMPOSE) down -v --remove-orphans

openapi: ## Exporta el contrato OpenAPI a docs/openapi.json (importable en Postman). Requiere la API levantada
	curl -sf http://localhost:$${PORT:-3000}/docs-json | python3 -m json.tool > docs/openapi.json
	@echo "docs/openapi.json actualizado"

psql: ## Abre una consola SQL en la base
	$(COMPOSE) exec db sh -c 'psql -U $$POSTGRES_USER -d $$POSTGRES_DB'

# ---------- Desarrollo local (requiere Node 22+) ----------

dev: .env ## Levanta solo Postgres y corre la API en modo watch
	$(COMPOSE) up -d --wait db
	npm run start:dev

build: ## Compila el proyecto
	npm run build

lint: ## Lint (oxlint) y chequeo de formato (Prettier)
	npm run lint
	npm run format:check

format: ## Formatea el código
	npm run format

# ---------- Tests ----------

test: ## Lint + tests unitarios + e2e, todo dentro de Docker (solo requiere Docker)
	$(TEST_COMPOSE) run --rm --build tests; status=$$?; $(TEST_COMPOSE) stop db-test > /dev/null; exit $$status

test-unit: ## Tests unitarios (local)
	npm test

test-e2e: db-test-up ## Tests e2e contra un Postgres efímero en Docker (local)
	npm run test:e2e

test-cov: ## Tests unitarios con reporte de cobertura (local)
	npm run test:cov

db-test-up: ## Levanta el Postgres de tests (puerto 5433)
	$(TEST_COMPOSE) up -d --wait db-test

db-test-down: ## Baja el Postgres de tests
	$(TEST_COMPOSE) stop db-test
