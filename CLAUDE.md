# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build & Run Commands

```bash
npm install        # Install dependencies
npm run build      # Compile TypeScript to dist/
npm start          # Run the MCP server
```

## Architecture

This is an MCP (Model Context Protocol) server that provides support assistance with RAG (Retrieval-Augmented Generation) capabilities.

### Core Components

- **`src/index.ts`** - Entry point, sets up StdioServerTransport for MCP communication
- **`src/server.ts`** - MCP server definition with all tool handlers
- **`src/types.ts`** - TypeScript interfaces (Document, User, Ticket, SearchResult)

### RAG System (`src/rag/`)

- **`embeddings.ts`** - Singleton embedding pipeline using Xenova/all-MiniLM-L6-v2 model
- **`search.ts`** - Cosine similarity search over document embeddings
- **`loader.ts`** - Data loading with in-memory caching; auto-generates embeddings for documents without them on startup

### Data Flow

1. Server startup loads users/tickets into memory, then initializes embeddings
2. Documents without embeddings get them generated and saved back to `data/docs.json`
3. `answer_question` tool: searches docs via embeddings → builds context with ticket/user info → calls Claude API for response

### MCP Tools

| Tool | Purpose |
|------|---------|
| `answer_question` | RAG-powered Q&A with optional ticket/user context |
| `get_ticket` | Retrieve ticket details (includes user info) |
| `get_user` | Retrieve user details |
| `search_docs` | Semantic search over documentation |
| `list_tickets` | List tickets with optional status filter |

### Key Dependencies

- `@modelcontextprotocol/sdk` - MCP server framework
- `@anthropic-ai/sdk` - Claude API for answer generation
- `@xenova/transformers` - Local embeddings (no external API needed)
- `zod` - Schema validation for tool parameters

### Environment

Requires `ANTHROPIC_API_KEY` environment variable for the `answer_question` tool.
