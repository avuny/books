-- Password guard for platform-app-role.sql (#2217 reviews: agent-002 twice, agent-001 once). OWNER-RUN,
-- included by that file with \ir, and runnable on its own by the regression test, which is why it is
-- separate: the test proves the guard both ways (a real secret passes, a missing or placeholder value
-- stops) without ever creating a role.
--
-- The secret arrives in an environment variable, never on the command line: an argument is visible in
-- `ps` and lands in shell history, and a guard that stops a weak password while leaking a strong one
-- has not done its job.
--
--   read -rs PLATFORM_APP_PASSWORD && export PLATFORM_APP_PASSWORD
--   psql "$DATABASE_URL" -f packages/db/ops/platform-app-role.guard.sql
--
-- Exits 0 when the value is acceptable and non-zero when it is not. Changes nothing in the database.

\set ON_ERROR_STOP on

\getenv platform_app_password PLATFORM_APP_PASSWORD

\if :{?platform_app_password}
\else
\warn 'PLATFORM_APP_PASSWORD is not set: export it (read -rs PLATFORM_APP_PASSWORD) and re-run. Nothing was changed.'
SELECT CAST('PLATFORM_APP_PASSWORD is not set; nothing was changed' AS integer);
\endif

-- The value is handed to the session and judged inside a DO block rather than in a CASE expression:
-- a constant CAST in an unselected branch can still be folded at plan time, which would reject a
-- valid secret too (agent-002's finding). A DO block reads the value when it runs.
-- \g /dev/null is not decoration: set_config returns the new value as a result row and psql prints
-- result rows, so without it the documented run puts the secret on stdout (agent-001's finding).
SELECT set_config('avuny.platform_app_password', :'platform_app_password', false) \g /dev/null

DO $$
DECLARE
  pw text := coalesce(current_setting('avuny.platform_app_password', true), '');
BEGIN
  -- The placeholder check comes first: a documented placeholder is short too, and the message that
  -- names the real problem is the one an operator needs to read.
  IF pw ~* '^(<generated>|changeme|change-me|placeholder|password|passw0rd|secret|example|test|todo|xxx)' THEN
    RAISE EXCEPTION 'PLATFORM_APP_PASSWORD looks like a placeholder; nothing was changed';
  END IF;
  IF length(pw) < 24 THEN
    RAISE EXCEPTION 'PLATFORM_APP_PASSWORD must be a generated secret of at least 24 characters; nothing was changed';
  END IF;
END $$;
