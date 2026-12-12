# CustomProfiles

Equicord userplugin. Local profile overrides (client-side and plugin-sided only.)

Requires **BadgeAPI**. Settings: **Equicord → Plugins → CustomProfiles**.

Overrides: toggle, display name, username, server nick, bio, pronouns, legacy username, banner, avatar, avatar decoration, nameplate, profile effect, display name styles, clan tag, profile gradient, accent color, account date, badges (discord presets + custom), named presets, json export/import.

Newest badge presets included: evolving **Account Age** (Seed → Primordial), **Streaming** (Newcomer → Phenomenon), **Game Time** (Casual → Eternal), **Game Variety** (Sampler → Universalist), the September 2026 **Nitro new look**, and the **Premium App** bot badge.

## Badge rendering and customization

All 84 presets use their full image URLs, including the 41 newer SVG images. Selected
badges appear on profiles, in **View Badges**, and in **Customize your badges**. The
profile row can put extra badges in Discord's overflow menu. Selecting a preset twice
does not duplicate it; Nitro subscription and boost badges show their highest selected tier.

Use Discord's badge customization view to hide or reorder badges, or use **Your Badges**
in the plugin settings. While badge overrides are active, these changes save locally
immediately, including changes to real badges shown alongside your selected badges.
They are independent of Discord's Save and Reset buttons. Unrelated real badges are preserved.
Settings also include a search across every preset category.

Evolving badge tooltips use Discord's category and tier layout and inherit the selected
tier's detailed artwork from the loaded badge catalog. The row keeps its small icon.
The editor also offers tooltip text, large image and animated image overrides. Without
matching catalog artwork, the row icon is used as a fallback. Activity counts default
to the selected tier's preset amount; matching native tiers keep their real count.

Under **Your Badges**, edit games played, hours played or streamed, and account age
in years and months. You can also set the unlocked date and rarity. These values
update the profile tooltip and badge details together; clearing a field restores
the automatic value. Numeric edits also reset a manual tooltip text override.
The comparison cards use the same counts and the viewer's corresponding badge.
Discord must have enabled badge comparisons, and both users must have that badge
available in their local catalog.

Overrides do not grant server-side badges. The existing optional **syncEnabled** setting
shares profile overrides with the configured sync service so other plugin users can see
them. Turn it off for local-only use.

## Valenced (Android)

An Android port for [Valenced](https://valenced.app) lives in [`valenced/`](valenced/). It keeps the same overrides and badge presets, client-side only, and builds to an installable plugin ZIP with the Valenced plugin CLI. See [`valenced/README.md`](valenced/README.md) for build and install steps.

Install it straight from your phone by adding this plugin repository in Valenced
(Settings → Valenced → Plugins → gear → Add repository):

```
https://manyplugins.github.io/CustomProfiles/index.json
```

No custom status.

## Install

Needs git + node lts.

**Windows:** `install.bat` or `.\install.ps1`

**Linux/macOS:** `chmod +x install.sh && ./install.sh`

Clones Equicord if missing, copies plugin, `pnpm install`, `pnpm build`, `pnpm inject`.

Custom path:

```bash
EQUICORD_PATH=/path/to/Equicord ./install.sh
```

```powershell
$env:EQUICORD_PATH = "C:\path\to\Equicord"; .\install.ps1
```

## After install

1. Restart Discord
2. Enable **CustomProfiles** in plugin settings

## Notes

- Per-account DataStore
- `CustomBadges` data migrates on first load
- Reload discord if avatar url change doesn't stick
- Close discord before install if inject fails
- Installers replace only `index.tsx`, preserve other files in the plugin folder, and stop on command failures before continuing to the next step.

## Development checks

```bash
npm install
npm test
```

These tests exercise badge rendering data, visibility, ordering, migration and the
Discord source patches. The desktop plugin itself still builds inside Equicord. A
running Discord client is needed to verify the final UI after an update. Android
checks and compatibility limitations are documented in `valenced/README.md`.
