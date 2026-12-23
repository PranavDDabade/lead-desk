import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb, migrate } from '../server/db.js';
import { addUser } from './helpers.js';

test('old notes keep their text after the migrations run', () => {
  // Build a database like production: only migrations 001 to 003 applied
  const dir = mkdtempSync(join(tmpdir(), 'lead-desk-'));
  for (const file of ['001_init.sql', '002_notes.sql', '003_notes_content.sql']) {
    copyFileSync(join('server', 'migrations', file), join(dir, file));
  }
  const db = openDb(':memory:');
  migrate(db, dir);
  rmSync(dir, { recursive: true });

  // An old note has text in `body` but nothing in `content`
  addUser(db, { id: 1, role: 'admin', team: 'sales' });
  db.prepare("INSERT INTO leads (id, name, email, message) VALUES (1, 'A', 'a@mail.example', 'Hi')").run();
  db.prepare("INSERT INTO notes (id, lead_id, author_id, body) VALUES (1, 1, 1, 'Old note')").run();
  // A newer note already has its own content, which must not be overwritten
  db.prepare("INSERT INTO notes (id, lead_id, author_id, body, content) VALUES (2, 1, 1, 'Old text', 'New text')").run();

  // Apply any newer migrations
  migrate(db);

  const notes = db.prepare('SELECT content FROM notes ORDER BY id').all();
  assert.equal(notes[0].content, 'Old note');
  assert.equal(notes[1].content, 'New text');
});