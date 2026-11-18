export const topics = [
  'general',
  'account',
  'deposits',
  'withdrawals',
  'games',
  'promotions',
  'payments',
  'other',
] as const;
export type Topic = (typeof topics)[number];
export type ConversationStatus = 'open' | 'closed';
export interface Message {
  id: string;
  conversationId: string;
  sender: 'visitor' | 'agent';
  body: string;
  createdAt: string;
}
export interface Conversation {
  id: string;
  name: string;
  email: string;
  topic: Topic;
  status: ConversationStatus;
  createdAt: string;
  updatedAt: string;
  lastMessage: string;
  unread: number;
}
export interface ConversationDetail {
  conversation: Conversation;
  messages: Message[];
}
export const topicLabels: Record<Topic, string> = {
  general: 'Consulta general',
  account: 'Mi cuenta y acceso',
  deposits: 'Cargas de saldo',
  withdrawals: 'Retiros',
  games: 'Juegos y plataforma',
  promotions: 'Promociones',
  payments: 'Cargas y retiros',
  other: 'Otra consulta',
};
