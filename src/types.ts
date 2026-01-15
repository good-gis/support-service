export interface Document {
  id: string;
  title: string;
  content: string;
  category: "faq" | "docs" | "troubleshooting";
  embedding?: number[];
}

export interface User {
  id: string;
  name: string;
  email: string;
  plan: "free" | "premium" | "enterprise";
  created_at: string;
}

export interface Ticket {
  id: string;
  user_id: string;
  subject: string;
  description: string;
  status: "open" | "in_progress" | "resolved" | "closed";
  priority?: "low" | "medium" | "high";
  created_at: string;
  updated_at?: string;
}

export interface SearchResult {
  document: Document;
  score: number;
}

export interface Task {
  id: string;
  ticket_id?: string;
  title: string;
  description: string;
  status: "pending" | "in_progress" | "completed" | "blocked";
  priority: "low" | "medium" | "high" | "urgent";
  assigned_to?: string;
  due_date?: string;
  created_at: string;
  updated_at?: string;
  tags?: string[];
}
