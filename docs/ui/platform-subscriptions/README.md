# Subscriptions screen captures (A7-01c)

Two captures of the subscriptions screen with the export button. Sample data, not a database: produced from a local production build of `apps/platform-web` against a mocked platform API.

- `subscriptions-desktop-1280.png`: 1280 wide, search filled with `nahda`, status `active`.
- `subscriptions-narrow-420.png`: 420 wide, the same.

What the narrow one is there to show: the filter row is search, status select and Export CSV. At 420 the search takes the full width and the select and the button wrap onto the next line, so the button stays reachable instead of being pushed off the edge. Measured in the same run as the capture: 13 nav links, all inside the viewport, no page-level horizontal overflow, and the Export CSV button present in both widths.

One caveat about the mock: it returns a fixed set of three subscriptions and does not apply the filters itself, so the rows above are not what a filtered request would return. The button sends the same filter object the list sends; that part is the code under review, not the capture.
