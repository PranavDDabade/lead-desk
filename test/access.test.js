import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, addUser } from './helpers.js';

test('a sales manager only sees sales leads', async () => {
  const t = await startTestServer();
  addUser(t.db, { id: 2, role: 'manager', team: 'sales' });
  await t.request('/api/leads', {
    method: 'POST',
    body: { name: 'Sales Lead', email: 's@mail.example', message: 'Hi', team: 'sales' },
  });
  await t.request('/api/leads', {
    method: 'POST',
    body: { name: 'Accounts Lead', email: 'a@mail.example', message: 'Hi', team: 'accounts' },
  });

  const res = await t.request('/api/leads', { userId: 2 });
  await t.close();

  assert.equal(res.body.length, 1);
  assert.equal(res.body[0].team, 'sales');
});

test('a sales manager cannot open or add notes to an accounts lead', async () => {
  const t = await startTestServer();
  addUser(t.db, { id: 2, role: 'manager', team: 'sales' });
  const lead = await t.request('/api/leads', {
    method: 'POST',
    body: { name: 'Accounts Lead', email: 'a@mail.example', message: 'Hi', team: 'accounts' },
  });

  const open = await t.request(`/api/leads/${lead.body.id}`, { userId: 2 });
  const note = await t.request(`/api/leads/${lead.body.id}/notes`, {
    method: 'POST',
    userId: 2,
    body: { text: 'Hello' },
  });
  await t.close();

  assert.equal(open.status, 404);
  assert.equal(note.status, 404);
});