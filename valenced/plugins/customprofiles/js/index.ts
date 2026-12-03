/**
 * CustomProfiles for Valenced.
 *
 * Local profile overrides for Discord Android: badges, display name,
 * username, bio, pronouns, avatar, banner and account creation date.
 * Client-side only — nothing is ever sent to Discord's API.
 */

import { setupBadgePatches } from "./patches/badges";
import { setupProfilePatches } from "./patches/profile";
import { DEFAULT_SETTINGS, type Settings } from "./profile";
import SettingsComponent from "./settings";

export default plugin<{ jsonStorage: Settings }>({
	// Eagerly load settings so patches read them synchronously.
	jsonStorage: {
		load: true,
		default: DEFAULT_SETTINGS,
	},
	start(api) {
		setupBadgePatches(api);
		setupProfilePatches(api);

		// Enabling after boot misses profiles that already rendered; a reload
		// applies the overrides everywhere.
		if (api.plugin.startedLate) api.plugin.requireReload();
	},
	stop() {
		// Every patch registers its own unpatch through `cleanup`.
	},
	SettingsComponent,
});