-- Test database only (throw-away, in memory). The Neon HTTP proxy re-does the SCRAM
-- password exchange on every HTTP request. With the default 4096 iterations that costs
-- about 130 ms per query on a CI runner (issue #284). Few iterations make it near zero.
-- This changes only how the test password is stored, not what the app or the tests do.
SET scram_iterations = 4;
ALTER USER postgres WITH PASSWORD 'postgres';
