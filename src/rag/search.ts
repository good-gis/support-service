import type { Document, SearchResult } from "../types.js";
import { getEmbedding } from "./embeddings.js";

function cosineSimilarity(a: number[], b: number[]): number {
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

export async function searchDocuments(
  query: string,
  documents: Document[],
  limit: number = 5
): Promise<SearchResult[]> {
  const queryEmbedding = await getEmbedding(query);

  const results: SearchResult[] = [];

  for (const doc of documents) {
    if (!doc.embedding) continue;

    const score = cosineSimilarity(queryEmbedding, doc.embedding);
    results.push({ document: doc, score });
  }

  results.sort((a, b) => b.score - a.score);

  return results.slice(0, limit);
}
