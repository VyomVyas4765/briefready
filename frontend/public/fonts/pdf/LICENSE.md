# PDF fonts

Static TrueType instances of the app's own fonts (see `frontend/src/styles/fonts/LICENSE.md`), made for the
PDF export, which can't read variable WOFF2 files: Hanken Grotesk at weights 400 and 600 and Newsreader at
optical size 24 (Latin and Latin Extended subsets merged), Noto Sans and Noto Serif Devanagari at weight 400.
They are generated from the WOFF2 files with fontTools (`instancer` and `merge`), without other changes.

All are licensed under the SIL Open Font License, Version 1.1; the full licence text and the copyright
notices are in `frontend/src/styles/fonts/LICENSE.md`.
