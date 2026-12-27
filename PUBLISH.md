# Publishing

Only the owner publishes, by typing `/markdown-it-npm-publish` in Claude Code
(or by running the script below in a terminal). Everything goes through
`tools/npm-publish.sh`, modelled on homr-web's:

- the working tree is clean, the branch is `main` and `main` is `origin/main`;
- the release tag `v<version>` exists, is pushed, and HEAD ships the same
  files as the tagged commit;
- the version is not already on npm;
- type check, Biome, tests, a fresh build and a `npm pack` content check;
- a prerelease (`1.0.0-alpha.3`) goes to the npm dist-tag `next`, a plain
  version to `latest`;
- the account uses a passkey, so the publish itself runs in a terminal with
  `--web` (npm prints a link to approve in the browser).

```
tools/npm-publish.sh --check-only        # every check, publishes nothing
tools/npm-publish.sh --skip-tests --web  # publish, from a terminal
```

The version in `package.json` is edited by hand, with its CHANGELOG entry, in
a release commit that carries the tag. `npm run ci` runs the type check,
Biome, the tests and the build; `npm pack --dry-run` lists what would ship.

1.0 is developed on the `v1` branch: merge it into `main` before releasing
from it (AbcMusicStudio, `docs/markdown-abc-package/overview.md`, phase 5).
