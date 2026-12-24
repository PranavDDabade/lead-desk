import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, addUser } from './helpers.js';

// Counts every query sent to the database from now on
function countQueries(db) {
  let count = 0;
  const prepare = db.prepare.bind(db);
  db.prepare = (sql) => {
    const statement = prepare(sql);
    for (const method of ['get', 'all', 'run']) {
      const original = statement[method].bind(statement);
      statement[method] = (...args) => {
        count += 1;
        return original(...args);
      };
    }
    return statement;
  };
  return () => count;
}

async function queriesForLeads(numberOfLeads) {
  const t = await startTestServer();
  addUser(t.db, { id: 1, role: 'admin', team: 'sales' });
  const insert = t.db.prepare('INSERT INTO leads (name, email, message, owner_id) VALUES (?, ?, ?, 1)');
  for (let i = 0; i < numberOfLeads; i++) insert.run(`Lead ${i}`, 'a@mail.example', 'Hi');

  const queries = countQueries(t.db);
  const res = await t.request('/api/leads', { userId: 1 });
  await t.close();

  assert.equal(res.body.length, numberOfLeads);
  return queries();
}

test('the leads list uses the same number of queries for 5 or 50 leads', async () => {
  assert.equal(await queriesForLeads(50), await queriesForLeads(5));
});

test('the leads list shows the owner name and notes count', async () => {
  const t = await startTestServer();
  addUser(t.db, { id: 1, role: 'admin', team: 'sales' });
  const addLead = t.db.prepare(
    'INSERT INTO leads (id, name, email, message, owner_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  );
  addLead.run(1, 'With owner', 'a@mail.example', 'Hi', 1, '2026-01-15T10:00:00.000Z');
  addLead.run(2, 'No owner', 'b@mail.example', 'Hi', null, '2026-01-14T10:00:00.000Z');
  const addNote = t.db.prepare("INSERT INTO notes (lead_id, author_id, body, content) VALUES (1, 1, 'Hi', 'Hi')");
  addNote.run();
  addNote.run();

  const res = await t.request('/api/leads', { userId: 1 });
  await t.close();

  assert.deepEqual(
    res.body.map((lead) => [lead.name, lead.owner_name, lead.notes_count]),
    [
      ['With owner', 'User 1', 2],
      ['No owner', null, 0],
    ],
  );
});