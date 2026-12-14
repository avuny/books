# Audit log captures (A7-01b)

Two captures of the audit screen after the date filter and the export button landed. They are sample data, not a database: produced from a local production build of `apps/platform-web` against a mocked platform API, so nothing here is a real customer's audit trail.

- `audit-desktop-1280.png`: 1280 wide, filters filled (resource `platform-payment`, action `confirm`, 2026-12-01 to 2026-12-07).
- `audit-narrow-420.png`: 420 wide, the same filters.

What the narrow one is there to show: the filter row is five controls wide, and at 420 it wraps instead of scrolling sideways. Measured in the same run as the capture, not by eye: 13 nav links, all of them inside the viewport, no page-level horizontal overflow (`documentElement.scrollWidth` equals the viewport width).

The mock serves three events, one of them anonymous (a failed login with no admin, shown as "System") and one carrying a `config.apiKey` in its `after` snapshot that reads `***` because the viewer masks credential-looking keys.
