-- Restores the TRUNCATE guard that 0036 was meant to add (PA-R6).
-- 0036 carries a journal timestamp lower than 0035, so a database whose newest applied
-- migration is 0035 never runs it (drizzle only applies entries newer than the last
-- applied one). Production is in that state. This migration is newer than everything,
-- and idempotent: it is a no-op in effect on a database that already has the trigger.
-- It also does not change the 0036 file or its journal entry, so applied history is intact.
DROP TRIGGER IF EXISTS platform_audit_events_append_only_truncate ON "platform_audit_events";
--> statement-breakpoint
CREATE TRIGGER platform_audit_events_append_only_truncate
  BEFORE TRUNCATE ON "platform_audit_events"
  FOR EACH STATEMENT EXECUTE FUNCTION platform_audit_events_append_only();
