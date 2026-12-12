# CustomProfiles — Valenced (Android)

Android port of [CustomProfiles](https://github.com/ManyPlugins/CustomProfiles) for
[Valenced](https://valenced.app), the Discord mobile client mod. Local profile overrides,
client-side only — nothing is ever sent to Discord's API.

## Features

- **Badges** — every preset from the desktop plugin, spoofed on your own profile:
  - Discord presets: Staff, Partnered Server Owner, HypeSquad, Bug Hunter, Early Supporter,
    gifting tiers, Nitro (classic + the September 2026 new look) and all Nitro tenure tiers,
    all server boost tiers, Quests, Legacy Username, Moderator Alumni, Active Developer,
    bot badges, Premium App.
  - The newest evolving badges (November 2026): **Account Age** (Seed → Primordial),
    **Streaming** (Newcomer → Phenomenon), **Game Time** (Casual → Eternal),
    **Game Variety** (Sampler → Universalist) — all ten tiers each, with Discord's own icons.
  - Orbs and Last Meadow custom-icon badges.
  - Only the highest Nitro tenure and boost tier are shown at once, like Discord does.
- Selected native and evolving badges also appear in the badge directory and
  **Customize your badges**. Hiding and ordering are stored locally; hidden badges
  remain in the directory so you can show them again.
- New SVG badge assets use Discord's bundled `SvgUri` renderer. The settings
  diagnostics show whether that renderer is available on the installed Discord build.
- **Profile** — display name, username, bio, pronouns, avatar URL, banner URL,
  account creation date, accent color and theme color data.
- A spoofed Nitro badge also flips Nitro perks on the client (theme colors, emoji, etc.).
- Named presets (save/load/delete) and JSON export/import, backed by plugin storage.

## Requirements

- [Valenced](https://valenced.app/docs/installation) on Android 7.0+ (Discord 351.1+).
- Node.js 22.18+ (or Bun) for the JS toolchain.
- JDK 17+ only if you use the Gradle packaging tasks; Node alone can build the bundle.

## Build

```bash
npm install          # or: bun install
npm run build        # bundles plugins/customprofiles/js -> plugins/customprofiles/build/js/index.js
```

## Install from the repository (easiest)

The plugin is published as a Valenced plugin repository. On your phone:

**Discord → Settings → Valenced → Plugins → gear icon → Add repository**, then paste:

```
https://manyplugins.github.io/CustomProfiles/index.json
```

Then open **Browse Plugins** (+), find **CustomProfiles**, and tap **Install**. Updates
arrive automatically afterwards.

The index and ZIPs are served by GitHub Pages from the `gh-pages` branch of this
repository; `pool/` there holds one `<id>@<version>.zip` per release.

## Package & install

```bash
./gradlew packageCustomprofiles    # -> build/dist/com.manyplugins.customprofiles@1.0.0.zip
```

Then either:

- **Sideload:** Discord → Settings → Valenced → Plugins → gear icon → Advanced →
  **Install from file** → pick the ZIP, or
- **Local repo:** `npm run serve` and add the printed URL as a plugin repository
  (Plugins → gear icon → Add repository).

Freshly installed plugins start disabled — enable CustomProfiles from the plugin list.
Enabling it after boot asks for one reload so already-rendered profiles pick up the overrides.

### Publishing an update

```bash
cd valenced
npm install
# bump "version" in plugins/customprofiles/manifest.json
npm run build
./gradlew packageCustomprofiles

mkdir -p pool
cp build/dist/com.manyplugins.customprofiles@<version>.zip pool/
npx valenced-plugin generate-index --dist pool \
    --base-url https://manyplugins.github.io/CustomProfiles/pool \
    --out index.repo.json

# publish to the gh-pages branch
git worktree add ../gh-pages gh-pages 2>/dev/null || git clone -b gh-pages . ../gh-pages
cp -r pool/. ../gh-pages/pool/
cp index.repo.json ../gh-pages/index.json
cd ../gh-pages && git add -A && git commit -m "Publish <version>" && git push
```

`index.json` is a pure function of `pool/`: delete a ZIP and regenerate to unpublish a
version. The client verifies every download against the `sha256` recorded in the index.

## Project layout

```
plugins/customprofiles/
├── manifest.json        # plugin metadata, dependencies, entry point
├── tsconfig.json
└── js/
    ├── index.ts         # plugin entry, lifecycles
    ├── settings.tsx     # settings UI (Discord design system)
    ├── badges.ts        # badge presets (kept in sync with the desktop plugin)
    ├── profile.ts       # data model, badge transforms, storage types
    └── patches/
        ├── badges.ts    # useBadges + badge helper patches
        └── profile.ts   # UserStore / UserProfileStore / avatar / snowflake patches
```

## How it works

Valenced plugins patch Discord's internal modules. This plugin:

- merges badges into the client's `useBadges` hook result for the current user
  (native badges keep their real badge ids and icon hashes, so Discord renders them itself),
- resolves custom badge image URLs through the badge helpers and profile rows,
  and routes SVG badge images through Discord's SVG renderer,
- adds local catalog entries for native and custom badges and keeps visibility and
  ordering in plugin storage,
- lets you set games played, game or streaming hours, account years and additional
  months from each active badge. Empty fields restore automatic values. Custom
  tooltip text takes precedence over the formatted count; changing a count clears
  that text. Counts preserve the selected badge tier and artwork,
- offers per-badge unlock dates and rarity choices, with Automatic retaining
  Discord's catalog values,
- overrides profile data through `UserStore`, `UserProfileStore`, the avatar URL module
  and snowflake utilities.

Patch points change as Discord updates. If a Discord update breaks something, the
override sections simply stop applying — nothing crashes, and Discord's own values show
through.

## Development

```bash
npm run typecheck      # tsc, needs @valenced/types from npm install
npm test               # badge transforms/catalog regression checks; Node 22.18+
npm run serve          # local plugin repository for testing on device
```
