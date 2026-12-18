COMPOSE := docker compose
TEST_COMPOSE := $(COMPOSE) --profile test

.PHONY: up down restart logs test

up: .env ## Levanta API + Postgres + Adminer (http://localhost:3000/docs)
	$(COMPOSE) up -d --build --wait api
	$(COMPOSE) up -d adminer
	@echo ""
	@echo "  API:     http://localhost:3000"
	@echo "  Swagger: http://localhost:3000/docs"
	@echo "  Adminer: http://localhost:8080  (servidor: db)"

down: ## Baja todo y borra los datos (volúmenes, contenedores huérfanos)
	$(TEST_COMPOSE) down -v --remove-orphans

restart: ## Reinicia el entorno conservando los datos
	$(TEST_COMPOSE) down
	$(MAKE) up

logs: ## Muestra los logs de la API
	$(COMPOSE) logs -f api

test: ## Lint + tests unitarios + e2e, todo dentro de Docker
	$(TEST_COMPOSE) run --rm --build tests; status=$$?; $(TEST_COMPOSE) stop db-test > /dev/null; exit $$status

# Prerrequisito de `up`, no es un comando: crea el .env la primera vez.
.env:
	@cp .env.example .env
	@echo "Se creó .env a partir de .env.example"
