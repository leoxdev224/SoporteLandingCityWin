import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type {
  Conversation,
  ConversationDetail,
  ConversationStatus,
  Message,
  Topic,
} from '../shared/types';

const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export interface Session {
  role: 'admin' | 'visitor';
  conversationId: string | null;
  expiresAt: number;
}

export function createStore(path: string, credentialVersion: string) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, topic TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open', createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL,
      lastMessage TEXT NOT NULL DEFAULT '', unread INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY, conversationId TEXT NOT NULL REFERENCES conversations(id),
      sender TEXT NOT NULL, body TEXT NOT NULL, createdAt TEXT NOT NULL, clientId TEXT NOT NULL,
      UNIQUE(conversationId, clientId)
    );
    CREATE INDEX IF NOT EXISTS message_conversation ON messages(conversationId, createdAt);
    CREATE TABLE IF NOT EXISTS sessions (
      tokenHash TEXT PRIMARY KEY, role TEXT NOT NULL, conversationId TEXT REFERENCES conversations(id),
      expiresAt INTEGER NOT NULL, credentialVersion TEXT NOT NULL
    );
  `);
  function getConversation(id: string) {
    return db.prepare('SELECT * FROM conversations WHERE id = ?').get(id) as unknown as
      Conversation | undefined;
  }
  return {
    close: () => db.close(),
    createConversation(name: string, email: string, topic: Topic): Conversation {
      const id = randomUUID();
      const now = new Date().toISOString();
      db.prepare(
        'INSERT INTO conversations (id, name, email, topic, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)',
      ).run(id, name, email, topic, now, now);
      return getConversation(id)!;
    },
    getConversation,
    detail(id: string): ConversationDetail | undefined {
      const conversation = getConversation(id);
      if (!conversation) return undefined;
      const messages = db
        .prepare(
          'SELECT id, conversationId, sender, body, createdAt FROM messages WHERE conversationId = ? ORDER BY createdAt, rowid',
        )
        .all(id) as unknown as Message[];
      return { conversation, messages };
    },
    list: () =>
      db
        .prepare('SELECT * FROM conversations ORDER BY updatedAt DESC')
        .all() as unknown as Conversation[],
    addMessage(conversationId: string, sender: Message['sender'], body: string, clientId: string) {
      const existing = db
        .prepare(
          'SELECT id, conversationId, sender, body, createdAt FROM messages WHERE conversationId = ? AND clientId = ?',
        )
        .get(conversationId, clientId) as unknown as Message | undefined;
      if (existing) return { message: existing, fresh: false };
      const message: Message = {
        id: randomUUID(),
        conversationId,
        sender,
        body,
        createdAt: new Date().toISOString(),
      };
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare('INSERT INTO messages VALUES (?, ?, ?, ?, ?, ?)').run(
          message.id,
          conversationId,
          sender,
          body,
          message.createdAt,
          clientId,
        );
        db.prepare(
          'UPDATE conversations SET updatedAt = ?, lastMessage = ?, unread = unread + ? WHERE id = ?',
        ).run(message.createdAt, body, sender === 'visitor' ? 1 : 0, conversationId);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      return { message, fresh: true };
    },
    markRead(id: string) {
      db.prepare('UPDATE conversations SET unread = 0 WHERE id = ?').run(id);
    },
    setStatus(id: string, status: ConversationStatus) {
      db.prepare('UPDATE conversations SET status = ? WHERE id = ?').run(status, id);
      return getConversation(id);
    },
    createSession(role: Session['role'], conversationId: string | null = null) {
      const token = randomBytes(32).toString('hex');
      const maxAge = role === 'admin' ? 8 * 3600 : 30 * 24 * 3600;
      db.prepare('DELETE FROM sessions WHERE expiresAt <= ?').run(Date.now());
      db.prepare('INSERT INTO sessions VALUES (?, ?, ?, ?, ?)').run(
        digest(token),
        role,
        conversationId,
        Date.now() + maxAge * 1000,
        role === 'admin' ? credentialVersion : '',
      );
      return { token, maxAge };
    },
    getSession(token: string | undefined): Session | undefined {
      if (!token || !/^[a-f0-9]{64}$/.test(token)) return undefined;
      const row = db
        .prepare('SELECT * FROM sessions WHERE tokenHash = ? AND expiresAt > ?')
        .get(digest(token), Date.now()) as unknown as
        (Session & { credentialVersion: string }) | undefined;
      if (row?.role === 'admin' && row.credentialVersion !== credentialVersion) return undefined;
      return row;
    },
    deleteSession(token: string) {
      db.prepare('DELETE FROM sessions WHERE tokenHash = ?').run(digest(token));
    },
  };
}
