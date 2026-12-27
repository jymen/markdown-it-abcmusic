# Publishing

1.0 is published by the owner only, once the plan's last phase is done
(AbcMusicStudio, `docs/markdown-abc-package/overview.md`, phase 5), through a
`tools/npm-publish.sh` like homr-web's: clean tree, tag `v<version>`, a
`--check-only` run, then `npm publish --web`.

Until then nothing is published. `npm run ci` runs the type check, Biome,
the tests and the build; `npm pack --dry-run` lists what would ship.

The version in `package.json` is edited by hand; there is no `npm version`
step in any script.
