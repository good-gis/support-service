import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";
import {
  loadDocuments,
  loadUsers,
  loadTickets,
  loadTasks,
  initializeEmbeddings,
  getUser,
  getTicket,
  getTask,
  getTasksByTicket,
  createTask,
  updateTask,
} from "./rag/loader.js";
import type { Task } from "./types.js";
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

  // === Task Management Tools ===

  server.tool(
    "create_task",
    "Create a new task, optionally linked to a ticket",
    {
      title: z.string().describe("Task title"),
      description: z.string().describe("Task description"),
      priority: z
        .enum(["low", "medium", "high", "urgent"])
        .describe("Task priority"),
      ticket_id: z.string().optional().describe("Optional linked ticket ID"),
      assigned_to: z.string().optional().describe("Optional assignee ID"),
      due_date: z.string().optional().describe("Optional due date (YYYY-MM-DD)"),
      tags: z.array(z.string()).optional().describe("Optional tags"),
    },
    async ({ title, description, priority, ticket_id, assigned_to, due_date, tags }) => {
      const task = await createTask({
        title,
        description,
        priority,
        status: "pending",
        ticket_id,
        assigned_to,
        due_date,
        tags,
      });

      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(task, null, 2),
          },
        ],
      };
    }
  );

  server.tool(
    "list_tasks",
    "List tasks with optional filters by status, priority, or ticket",
    {
      status: z
        .enum(["pending", "in_progress", "completed", "blocked"])
        .optional()
        .describe("Filter by task status"),
      priority: z
        .enum(["low", "medium", "high", "urgent"])
        .optional()
        .describe("Filter by priority"),
      ticket_id: z.string().optional().describe("Filter by linked ticket"),
    },
    async ({ status, priority, ticket_id }) => {
      const tasks = await loadTasks();

      let filtered = tasks;
      if (status) filtered = filtered.filter((t) => t.status === status);
      if (priority) filtered = filtered.filter((t) => t.priority === priority);
      if (ticket_id) filtered = filtered.filter((t) => t.ticket_id === ticket_id);

      // Sort by priority: urgent > high > medium > low
      const priorityOrder = { urgent: 0, high: 1, medium: 2, low: 3 };
      filtered.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);

      const summary = filtered.map((t) => ({
        id: t.id,
        title: t.title,
        status: t.status,
        priority: t.priority,
        ticket_id: t.ticket_id,
        assigned_to: t.assigned_to,
        due_date: t.due_date,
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

  server.tool(
    "update_task",
    "Update an existing task's status, priority, or other fields",
    {
      task_id: z.string().describe("The task ID to update"),
      status: z
        .enum(["pending", "in_progress", "completed", "blocked"])
        .optional()
        .describe("New status"),
      priority: z
        .enum(["low", "medium", "high", "urgent"])
        .optional()
        .describe("New priority"),
      assigned_to: z.string().optional().describe("New assignee"),
      due_date: z.string().optional().describe("New due date"),
    },
    async ({ task_id, status, priority, assigned_to, due_date }) => {
      const updates: Partial<Task> = {};
      if (status) updates.status = status;
      if (priority) updates.priority = priority;
      if (assigned_to) updates.assigned_to = assigned_to;
      if (due_date) updates.due_date = due_date;

      const task = await updateTask(task_id, updates);

      if (!task) {
        return {
          content: [
            {
              type: "text" as const,
              text: `Task ${task_id} not found`,
            },
          ],
        };
      }

      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(task, null, 2),
          },
        ],
      };
    }
  );

  server.tool(
    "get_project_status",
    "Get overall project status including task and ticket statistics",
    {},
    async () => {
      const tasks = await loadTasks();
      const tickets = await loadTickets();

      // Task statistics
      const taskStats = {
        total: tasks.length,
        by_status: {
          pending: tasks.filter((t) => t.status === "pending").length,
          in_progress: tasks.filter((t) => t.status === "in_progress").length,
          completed: tasks.filter((t) => t.status === "completed").length,
          blocked: tasks.filter((t) => t.status === "blocked").length,
        },
        by_priority: {
          urgent: tasks.filter((t) => t.priority === "urgent").length,
          high: tasks.filter((t) => t.priority === "high").length,
          medium: tasks.filter((t) => t.priority === "medium").length,
          low: tasks.filter((t) => t.priority === "low").length,
        },
      };

      // Ticket statistics
      const ticketStats = {
        total: tickets.length,
        by_status: {
          open: tickets.filter((t) => t.status === "open").length,
          in_progress: tickets.filter((t) => t.status === "in_progress").length,
          resolved: tickets.filter((t) => t.status === "resolved").length,
          closed: tickets.filter((t) => t.status === "closed").length,
        },
      };

      // Urgent items
      const urgentTasks = tasks
        .filter((t) => t.priority === "urgent" && t.status !== "completed")
        .map((t) => ({ id: t.id, title: t.title, status: t.status }));

      const highPriorityTasks = tasks
        .filter((t) => t.priority === "high" && t.status !== "completed")
        .map((t) => ({ id: t.id, title: t.title, status: t.status }));

      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(
              {
                tasks: taskStats,
                tickets: ticketStats,
                attention_needed: {
                  urgent_tasks: urgentTasks,
                  high_priority_tasks: highPriorityTasks,
                  blocked_tasks: tasks.filter((t) => t.status === "blocked").length,
                },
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
    "recommend_priorities",
    "Get AI-powered recommendations on task priorities and what to work on next",
    {
      context: z
        .string()
        .optional()
        .describe("Additional context for recommendations"),
    },
    async ({ context }) => {
      const tasks = await loadTasks();
      const tickets = await loadTickets();

      // Get active tasks (not completed)
      const activeTasks = tasks.filter((t) => t.status !== "completed");

      // Build context for Claude
      let analysisContext = "## Active Tasks:\n\n";
      for (const task of activeTasks) {
        const ticket = task.ticket_id ? getTicket(task.ticket_id) : null;
        const user = ticket ? getUser(ticket.user_id) : null;

        analysisContext += `### ${task.id}: ${task.title}\n`;
        analysisContext += `- Priority: ${task.priority}\n`;
        analysisContext += `- Status: ${task.status}\n`;
        if (task.due_date) analysisContext += `- Due: ${task.due_date}\n`;
        if (ticket) {
          analysisContext += `- Linked to: ${ticket.subject}\n`;
          if (user) analysisContext += `- User plan: ${user.plan}\n`;
        }
        if (task.tags) analysisContext += `- Tags: ${task.tags.join(", ")}\n`;
        analysisContext += "\n";
      }

      // Add ticket context
      const openTickets = tickets.filter(
        (t) => t.status === "open" || t.status === "in_progress"
      );
      analysisContext += "## Open Tickets:\n\n";
      for (const ticket of openTickets) {
        const user = getUser(ticket.user_id);
        analysisContext += `- ${ticket.id}: ${ticket.subject} (${ticket.priority || "no priority"})`;
        if (user) analysisContext += ` - ${user.plan} user`;
        analysisContext += "\n";
      }

      if (context) {
        analysisContext += `\n## Additional Context:\n${context}\n`;
      }

      const response = await anthropic.messages.create({
        model: "claude-sonnet-4-20250514",
        max_tokens: 1024,
        system: `You are a project management assistant. Analyze the tasks and tickets provided and give actionable recommendations on:
1. What should be worked on first and why
2. Any blocked or urgent items that need attention
3. Suggestions for improving workflow

Consider:
- Enterprise and premium users should have higher priority
- Blocked tasks need attention to unblock the team
- Urgent/high priority items should be addressed first
- Due dates and dependencies

Be concise and provide a prioritized action list. Respond in Russian.`,
        messages: [
          {
            role: "user",
            content: analysisContext,
          },
        ],
      });

      const textContent = response.content.find((c) => c.type === "text");
      return {
        content: [
          {
            type: "text" as const,
            text: textContent?.text || "Unable to generate recommendations",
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
  await loadTasks();
  console.error("Initializing embeddings (this may take a moment)...");
  await initializeEmbeddings();
  console.error("Server ready!");
  return createServer();
}
