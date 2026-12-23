import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers.js';

// Production runs in UTC.
process.env.TZ = 'UTC';

test('every copy of the API shows the same leads today count', async () => {
  // Two copies of the API sharing one database, like production
  const copyA = await startTestServer();
  const copyB = await startTestServer({ db: copyA.db });

  await copyA.request('/api/leads', {
    method: 'POST',
    body: { name: 'A', email: 'a@mail.example', message: 'Hi' },
  });

  const fromA = await copyA.request('/api/stats');
  const fromB = await copyB.request('/api/stats');
  await copyA.close();
  await copyB.close();

  assert.equal(fromA.body.leadsToday, 1);
  assert.equal(fromB.body.leadsToday, 1);
});

test('leads today counts from midnight IST', async () => {
  // 2:00 AM IST on 15 January, which is still 14 January in UTC
  const t = await startTestServer({ clock: () => new Date('2026-01-15T02:00:00+05:30') });

  const addLead = (istTime) =>
    t.db
      .prepare('INSERT INTO leads (name, email, message, created_at) VALUES (?, ?, ?, ?)')
      .run('A', 'a@mail.example', 'Hi', new Date(`${istTime}+05:30`).toISOString());

  addLead('2026-01-14T23:59:00'); // yesterday: not counted
  addLead('2026-01-15T00:00:00');
  addLead('2026-01-15T01:30:00');

  const res = await t.request('/api/stats');
  await t.close();

  assert.equal(res.body.leadsToday, 2);
});