# Platform dashboard captures (A7-01a)

`dashboard-desktop-1280.png` and `dashboard-narrow-420.png` are the admin dashboard screen as it
renders with the numbers a real install would show.

How they were produced, since this app has no browser test of its own:

- `apps/platform-web` built with `VITE_PLATFORM_API_URL` pointing at a local mock server that
  answers `GET /api/platform-auth/me` with a super admin and
  `GET /api/platform-dashboard` with a fixed set of metrics;
- `vite preview` served the build, and a headless Chrome loaded `/dashboard` at 1280x950 and
  420x900;
- the page reported no console errors and no horizontal overflow at 420px.

The mock exists only for the capture: the numbers are sample data, not a database.
