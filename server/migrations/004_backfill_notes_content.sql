-- Migration 003 never copied old notes: its WHERE condition was the wrong way round.
-- Fill in `content` for notes that are still missing it.
UPDATE notes SET content = body WHERE content IS NULL;