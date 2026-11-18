import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createStore } from '../server/store';

test('SQLite conserva el historial y revoca sesiones al cambiar credenciales', () => {
  const directory = mkdtempSync(join(tmpdir(), 'citywin-test-'));
  const path = join(directory, 'test.sqlite');
  try {
    const first = createStore(path, 'credentials-v1');
    const conversation = first.createConversation('Prueba', '', 'general');
    first.addMessage(conversation.id, 'visitor', 'Mensaje persistente', randomUUID());
    const admin = first.createSession('admin');
    const visitor = first.createSession('visitor', conversation.id);
    first.close();
    const restarted = createStore(path, 'credentials-v1');
    assert.equal(restarted.detail(conversation.id)?.messages[0].body, 'Mensaje persistente');
    assert.equal(restarted.getSession(admin.token)?.role, 'admin');
    restarted.close();
    const rotated = createStore(path, 'credentials-v2');
    assert.equal(rotated.getSession(admin.token), undefined);
    assert.equal(rotated.getSession(visitor.token)?.conversationId, conversation.id);
    rotated.close();
  } finally {
    for (const suffix of ['', '-wal', '-shm']) rmSync(`${path}${suffix}`, { force: true });
    rmdirSync(directory);
  }
});
