import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";
import {
  loadDocuments,
  loadUsers,
  loadTickets,
  initializeEmbeddings,
  getUser,
  getTicket,
} from "./rag/loader.js";
import { searchDocuments } from "./rag/search.js";

const anthropic = new Anthropic();

export function createServer(): McpServer {
  const server = new McpServer({
    name: "support-assistant",
    version: "1.0.0",
  });

  server.tool(
    "answer_question",
    "Answer a user support question using documentation and context",
    {
      question: z.string().describe("The user's question"),
      ticket_id: z
        .string()
        .optional()
        .describe("Optional ticket ID for context"),
      user_id: z.string().optional().describe("Optional user ID for context"),
    },
    async ({ question, ticket_id, user_id }) => {
      const documents = await loadDocuments();
      const searchResults = await searchDocuments(question, documents, 3);

      let context = "## Relevant Documentation:\n\n";
      for (const result of searchResults) {
        context += `### ${result.document.title}\n${result.document.content}\n\n`;
      }

      if (ticket_id) {
        const ticket = getTicket(ticket_id);
        if (ticket) {
          context += `## Current Ticket Context:\n`;
          context += `- Subject: ${ticket.subject}\n`;
          context += `- Description: ${ticket.description}\n`;
          context += `- Status: ${ticket.status}\n`;
          context += `- Priority: ${ticket.priority || "not set"}\n\n`;
        }
      }

      if (user_id) {
        const user = getUser(user_id);
        if (user) {
          context += `## User Information:\n`;
          context += `- Name: ${user.name}\n`;
          context += `- Plan: ${user.plan}\n`;
          context += `- Member since: ${user.created_at}\n\n`;
        }
      }

      const response = await anthropic.messages.create({
        model: "claude-sonnet-4-20250514",
        max_tokens: 1024,
        system: `You are a helpful support assistant. Use the provided documentation and context to answer user questions accurately and helpfully.
If the question cannot be answered from the provided documentation, say so honestly.
Always be polite and professional. Respond in the same language as the question.`,
        messages: [
          {
            role: "user",
            content: `${context}\n## User Question:\n${question}`,
          },
        ],
      });

      const textContent = response.content.find((c) => c.type === "text");
      return {
        content: [
          {
            type: "text" as const,
            text: textContent?.text || "Unable to generate response",
          },
        ],
      };
    }
  );

  server.tool(
    "get_ticket",
    "Get information about a support ticket",
    {
      ticket_id: z.string().describe("The ticket ID to look up"),
    },
    async ({ ticket_id }) => {
      const ticket = getTicket(ticket_id);

      if (!ticket) {
        return {
          content: [
            {
              type: "text" as const,
              text: `Ticket ${ticket_id} not found`,
            },
          ],
        };
      }

      const user = getUser(ticket.user_id);

      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(
              {
                ...ticket,
                user_name: user?.name,
                user_email: user?.email,
                user_plan: user?.plan,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  server.tool(
    "get_user",
    "Get information about a user",
    {
      user_id: z.string().describe("The user ID to look up"),
    },
    async ({ user_id }) => {
      const user = getUser(user_id);

      if (!user) {
        return {
          content: [
            {
              type: "text" as const,
              text: `User ${user_id} not found`,
            },
          ],
        };
      }

      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(user, null, 2),
          },
        ],
      };
    }
  );

  server.tool(
    "search_docs",
    "Search the documentation for relevant articles",
    {
      query: z.string().describe("The search query"),
      limit: z.number().optional().default(5).describe("Number of results"),
    },
    async ({ query, limit }) => {
      const documents = await loadDocuments();
      const results = await searchDocuments(query, documents, limit);

      const formatted = results.map((r) => ({
        id: r.document.id,
        title: r.document.title,
        category: r.document.category,
        score: r.score.toFixed(3),
        preview: r.document.content.substring(0, 150) + "...",
      }));

      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(formatted, null, 2),
          },
        ],
      };
    }
  );

  server.tool(
    "list_tickets",
    "List all support tickets with optional status filter",
    {
      status: z
        .enum(["open", "in_progress", "resolved", "closed"])
        .optional()
        .describe("Filter by ticket status"),
    },
    async ({ status }) => {
      await loadTickets();
      const tickets = await loadTickets();

      const filtered = status
        ? tickets.filter((t) => t.status === status)
        : tickets;

      const summary = filtered.map((t) => ({
        id: t.id,
        subject: t.subject,
        status: t.status,
        priority: t.priority,
        created_at: t.created_at,
      }));

      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(summary, null, 2),
          },
        ],
      };
    }
  );

  return server;
}

export async function initializeServer(): Promise<McpServer> {
  console.error("Loading data...");
  await loadUsers();
  await loadTickets();
  console.error("Initializing embeddings (this may take a moment)...");
  await initializeEmbeddings();
  console.error("Server ready!");
  return createServer();
}
