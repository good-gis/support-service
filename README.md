# Support Service

MCP-сервер для поддержки пользователей с RAG (Retrieval-Augmented Generation).

## Возможности

- **RAG**: поиск по документации с использованием локальных embeddings (MiniLM)
- **MCP**: интеграция с Claude Code через Model Context Protocol
- **Контекст**: учитывает данные пользователя и тикета при ответе

## Установка

```bash
npm install
npm run build
```

## Настройка Claude Code

Добавьте в `~/.claude.json`:

```json
{
  "mcpServers": {
    "support": {
      "command": "node",
      "args": ["/path/to/support-service/dist/index.js"],
      "env": {
        "ANTHROPIC_API_KEY": "your-api-key"
      }
    }
  }
}
```

## MCP Tools

### answer_question

Отвечает на вопрос пользователя, используя документацию и контекст.

| Параметр | Тип | Описание |
|----------|-----|----------|
| question | string | Вопрос пользователя |
| ticket_id | string? | ID тикета для контекста |
| user_id | string? | ID пользователя для контекста |

### get_ticket

Получает информацию о тикете.

| Параметр | Тип | Описание |
|----------|-----|----------|
| ticket_id | string | ID тикета |

### get_user

Получает информацию о пользователе.

| Параметр | Тип | Описание |
|----------|-----|----------|
| user_id | string | ID пользователя |

### search_docs

Поиск по документации.

| Параметр | Тип | Описание |
|----------|-----|----------|
| query | string | Поисковый запрос |
| limit | number? | Количество результатов (по умолчанию 5) |

### list_tickets

Список тикетов с фильтрацией по статусу.

| Параметр | Тип | Описание |
|----------|-----|----------|
| status | string? | Фильтр: open, in_progress, resolved, closed |

## Примеры использования

```
# Ответ на вопрос с контекстом тикета
answer_question question="Почему не работает авторизация?" ticket_id="ticket-001"

# Поиск по документации
search_docs query="API ошибки" limit=3

# Информация о тикете
get_ticket ticket_id="ticket-001"
```

## Структура данных

### data/docs.json

Документация и FAQ с embeddings:

```json
{
  "id": "auth-001",
  "title": "Проблемы с авторизацией",
  "content": "...",
  "category": "troubleshooting",
  "embedding": [...]
}
```

### data/users.json

```json
{
  "id": "user-001",
  "name": "Иван Иванов",
  "email": "ivan@example.com",
  "plan": "premium",
  "created_at": "2024-01-15"
}
```

### data/tickets.json

```json
{
  "id": "ticket-001",
  "user_id": "user-001",
  "subject": "Не работает авторизация",
  "description": "При входе получаю ошибку 401",
  "status": "open",
  "priority": "high",
  "created_at": "2024-03-10"
}
```

## Технологии

- **MCP SDK** — Model Context Protocol
- **Anthropic SDK** — Claude API для генерации ответов
- **@xenova/transformers** — локальные embeddings (all-MiniLM-L6-v2)
- **TypeScript** — типизация
