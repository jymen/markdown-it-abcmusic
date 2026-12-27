# Parity fixtures

`test/parity.test.ts` checks that the package draws every case in `cases.mjs`
exactly as AbcMusicStudio does. The expected files in `test/fixtures/parity/`
are written by the app's own code (`drawAbcBlock` and `renderMarkdown` of its
`src/lib/server/`), run from the AbcMusicStudio checkout beside this repository
(`../AbcMusicStudioSvelte`), which is only read:

```bash
cd ../AbcMusicStudioSvelte
PARITY_OUT=$OLDPWD/test/fixtures/parity \
  npx vite-node --config $OLDPWD/tools/parity/vite.config.mts $OLDPWD/tools/parity/generate.ts
```

Per case: `<id>.abc` (the block's ABC), `<id>.drawing.json` (the exact drawing
or abc2svg's messages) and `<id>.html` (the cleaned block as markdown renders
it). The cases are written for this test; none comes from a tune site.

Regenerate after a change to the app's drawing; the package follows the app
until the app draws through the package (plan phase 5), after which these
fixtures are the package's own snapshots.
