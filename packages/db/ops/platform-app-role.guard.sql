-- Password guard for platform-app-role.sql (#2217 review, agent-002). OWNER-RUN, included by that
-- file with \ir, and runnable on its own by the regression test, which is why it is separate: the
-- test proves the guard both ways (a real secret passes, a missing or placeholder value stops)
-- without ever creating a role.
--
--   psql "$DATABASE_URL" -v platform_app_password="<generated secret>" \
--     -f packages/db/ops/platform-app-role.guard.sql
--
-- Exits 0 when the value is acceptable and non-zero when it is not. Changes nothing in the database.

\set ON_ERROR_STOP on

\if :{?platform_app_password}
\else
\warn 'platform_app_password is not set: re-run with -v platform_app_password=<generated secret>. Nothing was changed.'
SELECT CAST('platform_app_password is not set; nothing was changed' AS integer);
\endif

-- The value is handed to the session and judged inside a DO block rather than in a CASE expression:
-- a constant CAST in an unselected branch can still be folded at plan time, which would reject a
-- valid secret too (agent-002's finding). A DO block reads the value when it runs.
-- A custom setting needs a qualified name (one dot) or Postgres rejects it as an unrecognised
-- parameter, which is what CI caught on the first attempt at this file.
SELECT set_config('avuny.platform_app_password', :'platform_app_password', false);

DO $$
DECLARE
  pw text := coalesce(current_setting('avuny.platform_app_password', true), '');
BEGIN
  -- The placeholder check comes first: a documented placeholder is short too, and the message that
  -- names the real problem is the one an operator needs to read.
  IF pw ~* '^(<generated>|changeme|change-me|placeholder|password|passw0rd|secret|example|test|todo|xxx)' THEN
    RAISE EXCEPTION 'platform_app_password looks like a placeholder; nothing was changed';
  END IF;
  IF length(pw) < 24 THEN
    RAISE EXCEPTION 'platform_app_password must be a generated secret of at least 24 characters; nothing was changed';
  END IF;
END $$;
