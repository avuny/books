# App assets (placeholder)

`icon.png` and `splash-icon.png` are **placeholders**, generated as
solid colours so `expo prebuild` (and `expo run:android`) has files to
work with — `app.json` references them, but the directory never landed
in the repo, and prebuild fails without them. That blocked the CI
emulator preview (#790) at the prebuild step.

Replace both with the real brand assets before any store build or
public release. The icon should stay 1024×1024 (what Expo wants for
the Android adaptive icon); the splash mark sits on the `#ffffff`
background set in `app.json`.
