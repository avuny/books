# Platform dashboard captures (A7-01a)

`dashboard-desktop-1280.png` and `dashboard-narrow-420.png` are the admin dashboard screen as it
renders with the numbers a real install would show.

How they were produced, since this app has no browser test of its own:

- `apps/platform-web` built with `VITE_PLATFORM_API_URL` pointing at a local mock server that
  answers `GET /api/platform-auth/me` with a super admin and `GET /api/platform-dashboard` with a
  fixed set of metrics;
- `vite preview` served the build, and a headless Chrome loaded `/dashboard` at 1280x950 and
  420x900;
- the mock exists only for the capture: the numbers are sample data, not a database. Its failing
  job is `entitlement.drift_check` with that job's own message, so the card is not pairing a key
  with another job's text.

What the narrow capture shows, measured in the same run rather than eyeballed: all 13 nav links
render inside the viewport, the nav is not clipped, and the page does not scroll sideways. The
header grows to several rows to keep every item reachable, which is the trade this nav makes at
phone width; it is the shared admin shell, so every admin screen behaves the same way.
