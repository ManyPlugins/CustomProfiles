/**
 * CustomProfiles for Valenced.
 *
 * Local profile overrides for Discord Android: badges, display name,
 * username, bio, pronouns, avatar, banner and account creation date.
 * Client-side only — nothing is ever sent to Discord's API.
 */

import { bindLogger, log, setUserId } from "./diagnostics";
import { setupBadgeImages } from "./badgeImages";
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
		bindLogger(api.logger);
		log("plugin started");

		try {
			const store = api.unscoped.discord.flux.Stores.UserStore as unknown as
				| { getCurrentUser?: () => { id: string } | undefined }
				| undefined;
			setUserId(String(store?.getCurrentUser?.()?.id ?? ""));
		} catch {
			// Store not ready; the badge patches resolve the id lazily.
		}

		setupBadgeImages(api);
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
