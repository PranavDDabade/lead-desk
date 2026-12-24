import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb, migrate } from '../server/db.js';
import { startTestServer, addUser } from './helpers.js';

const count = (db, table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;

test('sending the same form twice saves one lead and sends one email', async () => {
  // Two copies of the API sharing one database, like production
  const copyA = await startTestServer();
  const copyB = await startTestServer({ db: copyA.db });
  const body = { name: 'A', email: 'a@mail.example', message: 'Hi', submission_id: 'form-1' };

  const [first, second] = await Promise.all([
    copyA.request('/api/leads', { method: 'POST', body }),
    copyB.request('/api/leads', { method: 'POST', body }),
  ]);
  await copyA.close();
  await copyB.close();

  assert.equal(count(copyA.db, 'leads'), 1);
  assert.equal(count(copyA.db, 'outbox'), 1);
  assert.equal(first.body.id, second.body.id);
});

test('different forms are all saved', async () => {
  const t = await startTestServer();
  const body = { name: 'A', email: 'a@mail.example', message: 'Hi' };
  await t.request('/api/leads', { method: 'POST', body: { ...body, submission_id: 'form-1' } });
  await t.request('/api/leads', { method: 'POST', body: { ...body, submission_id: 'form-2' } });
  // Forms that send no submission_id must still work
  await t.request('/api/leads', { method: 'POST', body });
  await t.request('/api/leads', { method: 'POST', body });
  await t.close();

  assert.equal(count(t.db, 'leads'), 4);
  assert.equal(count(t.db, 'outbox'), 4);
});

test('the migration merges old duplicate leads and keeps their notes and owner', () => {
  // Build a database with only migrations 001 to 004 applied
  const dir = mkdtempSync(join(tmpdir(), 'lead-desk-'));
  const files = ['001_init.sql', '002_notes.sql', '003_notes_content.sql', '004_backfill_notes_content.sql'];
  for (const file of files) copyFileSync(join('server', 'migrations', file), join(dir, file));
  const db = openDb(':memory:');
  migrate(db, dir);
  rmSync(dir, { recursive: true });

  // Leads 1 and 2 are the same form. The note and the owner are on the second one.
  addUser(db, { id: 1, role: 'admin', team: 'sales' });
  const addLead = db.prepare(
    "INSERT INTO leads (id, name, email, message, submission_id, owner_id) VALUES (?, 'A', 'a@mail.example', 'Hi', ?, ?)",
  );
  addLead.run(1, 'form-1', null);
  addLead.run(2, 'form-1', 1);
  addLead.run(3, 'form-2', null);
  addLead.run(4, null, null);
  addLead.run(5, null, null);
  db.prepare("INSERT INTO notes (lead_id, author_id, body, content) VALUES (2, 1, 'Called', 'Called')").run();

  migrate(db);

  const leads = db.prepare('SELECT id, owner_id FROM leads ORDER BY id').all();
  assert.deepEqual(leads.map((lead) => lead.id), [1, 3, 4, 5]);
  assert.equal(leads[0].owner_id, 1);
  assert.equal(db.prepare('SELECT lead_id FROM notes').get().lead_id, 1);
});