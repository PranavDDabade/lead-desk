import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers.js';

// Production runs in UTC. Without this line the bug is hidden on a laptop set to IST.
process.env.TZ = 'UTC';

test('the summary covers the whole previous day in IST', async () => {
  assert.equal(new Date().getTimezoneOffset(), 0, 'this test must run in UTC');

  // The scheduler runs at 9:00 AM IST on 15 January
  const t = await startTestServer({ clock: () => new Date('2026-01-15T09:00:00+05:30') });

  const addLead = (name, istTime) =>
    t.db
      .prepare('INSERT INTO leads (name, email, message, created_at) VALUES (?, ?, ?, ?)')
      .run(name, 'a@mail.example', 'Hi', new Date(`${istTime}+05:30`).toISOString());

  addLead('13 Jan, 11:59 PM', '2026-01-13T23:59:00'); // the day before: not included
  addLead('14 Jan, 12:00 AM', '2026-01-14T00:00:00');
  addLead('14 Jan, 2:00 AM', '2026-01-14T02:00:00');
  addLead('14 Jan, 11:59 PM', '2026-01-14T23:59:00');
  addLead('15 Jan, 12:00 AM', '2026-01-15T00:00:00'); // today: not included

  const res = await t.request('/api/internal/digest', { method: 'POST' });
  await t.close();

  assert.equal(res.body.date, '2026-01-14');
  assert.deepEqual(
    res.body.leads.map((lead) => lead.name),
    ['14 Jan, 12:00 AM', '14 Jan, 2:00 AM', '14 Jan, 11:59 PM'],
  );
});