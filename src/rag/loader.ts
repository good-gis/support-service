import { readFile, writeFile } from "fs/promises";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import type { Document, User, Ticket, Task } from "../types.js";
import { getEmbedding } from "./embeddings.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = join(__dirname, "../../data");

let documentsCache: Document[] | null = null;
let usersCache: User[] | null = null;
let ticketsCache: Ticket[] | null = null;
let tasksCache: Task[] | null = null;

export async function loadDocuments(): Promise<Document[]> {
  if (documentsCache) return documentsCache;

  const filePath = join(dataDir, "docs.json");
  const data = await readFile(filePath, "utf-8");
  documentsCache = JSON.parse(data);
  return documentsCache!;
}

export async function loadUsers(): Promise<User[]> {
  if (usersCache) return usersCache;

  const filePath = join(dataDir, "users.json");
  const data = await readFile(filePath, "utf-8");
  usersCache = JSON.parse(data);
  return usersCache!;
}

export async function loadTickets(): Promise<Ticket[]> {
  if (ticketsCache) return ticketsCache;

  const filePath = join(dataDir, "tickets.json");
  const data = await readFile(filePath, "utf-8");
  ticketsCache = JSON.parse(data);
  return ticketsCache!;
}

export async function initializeEmbeddings(): Promise<void> {
  const documents = await loadDocuments();

  let needsUpdate = false;

  for (const doc of documents) {
    if (!doc.embedding) {
      console.error(`Generating embedding for: ${doc.id}`);
      const text = `${doc.title}\n${doc.content}`;
      doc.embedding = await getEmbedding(text);
      needsUpdate = true;
    }
  }

  if (needsUpdate) {
    const filePath = join(dataDir, "docs.json");
    await writeFile(filePath, JSON.stringify(documents, null, 2));
    console.error("Embeddings saved to docs.json");
  }

  documentsCache = documents;
}

export function getUser(userId: string): User | undefined {
  return usersCache?.find((u) => u.id === userId);
}

export function getTicket(ticketId: string): Ticket | undefined {
  return ticketsCache?.find((t) => t.id === ticketId);
}

export async function loadTasks(): Promise<Task[]> {
  if (tasksCache) return tasksCache;

  const filePath = join(dataDir, "tasks.json");
  const data = await readFile(filePath, "utf-8");
  tasksCache = JSON.parse(data);
  return tasksCache!;
}

export function getTask(taskId: string): Task | undefined {
  return tasksCache?.find((t) => t.id === taskId);
}

export function getTasksByTicket(ticketId: string): Task[] {
  return tasksCache?.filter((t) => t.ticket_id === ticketId) || [];
}

export function getTasksByPriority(priority: Task["priority"]): Task[] {
  return tasksCache?.filter((t) => t.priority === priority) || [];
}

export function getTasksByStatus(status: Task["status"]): Task[] {
  return tasksCache?.filter((t) => t.status === status) || [];
}

export async function saveTasks(): Promise<void> {
  if (!tasksCache) return;
  const filePath = join(dataDir, "tasks.json");
  await writeFile(filePath, JSON.stringify(tasksCache, null, 2));
}

export async function createTask(task: Omit<Task, "id" | "created_at">): Promise<Task> {
  await loadTasks();

  const newTask: Task = {
    ...task,
    id: `task-${String(tasksCache!.length + 1).padStart(3, "0")}`,
    created_at: new Date().toISOString().split("T")[0],
  };

  tasksCache!.push(newTask);
  await saveTasks();
  return newTask;
}

export async function updateTask(taskId: string, updates: Partial<Task>): Promise<Task | null> {
  await loadTasks();

  const index = tasksCache!.findIndex((t) => t.id === taskId);
  if (index === -1) return null;

  tasksCache![index] = {
    ...tasksCache![index],
    ...updates,
    updated_at: new Date().toISOString().split("T")[0],
  };

  await saveTasks();
  return tasksCache![index];
}
