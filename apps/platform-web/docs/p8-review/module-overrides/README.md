## Module display overrides: the editor screen

Screenshots of the catalog viewer's new module editor, captured against `vite preview`
with a mocked API, the same way the P8 review set in the parent folder was captured.

English only: the admin app is English-only in v1 by decision Q22
(`apps/platform-web/src/i18n/i18n.ts`), so there is no Arabic chrome to capture. Arabic
text appears inside the fields, because module names and descriptions are per-language.

- `01-registry-overridden-{desktop,narrow}-{light,dark}.png` - the tenant modules table with
  one module carrying an override: display name, the Overridden badge, the description under
  the name, and the Edit action.
- `01b-registry-actions-narrow-{light,dark}.png` - the same narrow view scrolled sideways to
  show the Edit action, because the modules table scrolls horizontally at 480px exactly like
  the sidebar table above it.
- `02-module-editor-{desktop,narrow}-{light,dark}.png` - the editor dialog prefilled from the
  stored override: name in both languages, description in both languages, Reset and Save.
