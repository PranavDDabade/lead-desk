-- One form submission must create only one lead.
-- Merge old duplicates into the first lead, then let the database block new ones.

-- An empty id is not a real id
UPDATE leads SET submission_id = NULL WHERE submission_id = '';

-- Move notes from the duplicates to the first lead
UPDATE notes SET lead_id = (
  SELECT MIN(first.id) FROM leads AS first
  JOIN leads AS dup ON dup.submission_id = first.submission_id
  WHERE dup.id = notes.lead_id
)
WHERE lead_id IN (SELECT id FROM leads WHERE submission_id IS NOT NULL);

-- Keep the owner if only a duplicate had one
UPDATE leads SET owner_id = (
  SELECT dup.owner_id FROM leads AS dup
  WHERE dup.submission_id = leads.submission_id AND dup.owner_id IS NOT NULL
  ORDER BY dup.id LIMIT 1
)
WHERE owner_id IS NULL AND submission_id IS NOT NULL;

DELETE FROM leads
WHERE submission_id IS NOT NULL
  AND id NOT IN (SELECT MIN(id) FROM leads WHERE submission_id IS NOT NULL GROUP BY submission_id);

CREATE UNIQUE INDEX leads_submission_id ON leads (submission_id);