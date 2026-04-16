// In-memory conversation history per user (last 10 messages)
const conversations = new Map<string, Array<{ role: 'user' | 'assistant'; content: string }>>();
const MAX_HISTORY = 10;

export function addMessage(userId: string, role: 'user' | 'assistant', content: string): void {
  const history = conversations.get(userId) ?? [];
  history.push({ role, content });
  if (history.length > MAX_HISTORY) history.shift();
  conversations.set(userId, history);
}

export function getHistory(userId: string): Array<{ role: 'user' | 'assistant'; content: string }> {
  return conversations.get(userId) ?? [];
}

export function clearHistory(userId: string): void {
  conversations.delete(userId);
}
