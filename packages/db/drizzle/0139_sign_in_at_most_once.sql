-- #2223: at-most-once for the rows a sign-in writes, so a retried write is safe.
--
-- #2220 bounded the sign-in request and left a stalled write failing visibly, because the driver's
-- "Error connecting to database" does not prove the statement never ran: a request that timed out
-- after dispatch may have executed, and a second createSession would leave one sign-in with two live
-- sessions. Two reviewers refused the write retry on exactly that ground and they were right. The
-- cure is not a better reading of the error; it is making the write land where one write lands.
--
-- `sign_in_request_id` carries the request id of the sign-in that wrote the row, and only the
-- sign-in path sets it. Both indexes are partial on `is not null`, which is what makes this
-- migration safe on a live table: every existing row in both tables has NULL here, and NULLs are
-- not in a partial unique index. There is no pre-existing duplicate to find, delete or decide
-- about - for `audit_events` that matters, because its existing `request_id` is a correlation id
-- that several auth routes legitimately write more than once per request, and history may already
-- hold repeats of it. That is why the guarantee lives on a new column rather than on that one.
ALTER TABLE "sessions" ADD COLUMN "sign_in_request_id" text;--> statement-breakpoint
ALTER TABLE "audit_events" ADD COLUMN "sign_in_request_id" text;--> statement-breakpoint
CREATE UNIQUE INDEX "sessions_sign_in_request_id_uidx" ON "sessions" USING btree ("sign_in_request_id") WHERE "sessions"."sign_in_request_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "audit_events_sign_in_request_id_uidx" ON "audit_events" USING btree ("sign_in_request_id") WHERE "audit_events"."sign_in_request_id" is not null;
