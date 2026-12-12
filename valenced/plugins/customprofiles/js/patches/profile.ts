/**
 * Profile field patches.
 *
 * Applies the overrides to the current user only:
 * - `UserStore.getUser` / `getCurrentUser`: display name, username,
 *   premium type (a spoofed Nitro badge implies Nitro perks).
 * - avatar module (`getUserAvatarURL` / `getUserAvatarSource`): avatar URL.
 * - `UserProfileStore.getUserProfile`: bio, pronouns, banner, accent color,
 *   theme colors, and the "subscriber/boosting since" dates.
 * - snowflake utils (`extractTimestamp`): account creation date.
 *
 * Everything is client-side: nothing is sent to Discord's API.
 */

import { Stores, getStore } from "@valenced/discord/flux";
import { getModules } from "@valenced/modules/finders";
import { withProps } from "@valenced/modules/finders/filters";
import { after, instead } from "@valenced/patcher";
import type { PluginApi } from "@valenced/plugins/types";
import {
	createOverlay,
	getDisplayNativeBadges,
	hasSpoofedNitro,
	isEnabled,
	normalizeProfileData,
	type ProfileData,
	type Settings,
} from "../profile";

interface UserLike {
	id?: string;
	userId?: string;
	user?: { id?: string } | null;
	[key: string]: unknown;
}

interface UserStoreLike {
	getCurrentUser(): UserLike | undefined;
	getUser(id: string): UserLike | undefined;
}

interface AvatarUtils {
	getUserAvatarURL(
		user: UserLike | null | undefined,
		...args: unknown[]
	): string;
	getUserAvatarSource(
		user: UserLike | null | undefined,
		...args: unknown[]
	): { uri: string };
}

interface UserProfileLike extends UserLike {
	getBannerURL?(options?: { canAnimate?: boolean; size?: number }): string;
	getPreviewBanner?(
		banner: string | null,
		canAnimate?: boolean,
		size?: number,
	): string;
}

interface UserProfileStoreLike {
	getUserProfile(userId: string): UserProfileLike | null | undefined;
}

export function setupProfilePatches(api: PluginApi<{ jsonStorage: Settings }>) {
	const { cleanup, jsonStorage } = api;

	const getProfile = (): ProfileData => {
		const profile = normalizeProfileData(jsonStorage.cache?.profile);
		if (jsonStorage.cache?.enabled === false) profile.enabled = false;
		return profile;
	};

	let currentUserId: string | undefined;
	cleanup(
		getStore("UserStore", store => {
			currentUserId = (
				store as unknown as UserStoreLike
			).getCurrentUser?.()?.id;
		}),
	);

	let resolvingCurrentUser = false;
	const getCurrentUserId = (): string | undefined => {
		if (resolvingCurrentUser) return currentUserId;
		resolvingCurrentUser = true;
		try {
			currentUserId = (
				Stores.UserStore as unknown as UserStoreLike | undefined
			)?.getCurrentUser?.()?.id;
		} catch {
			// Store not ready yet.
		} finally {
			resolvingCurrentUser = false;
		}
		return currentUserId;
	};

	const isSelf = (user: UserLike | null | undefined): boolean => {
		const id = user?.id ?? user?.userId;
		if (id == null) return false;
		return String(id) === getCurrentUserId();
	};

	const mergeUser = (
		user: UserLike | undefined,
	): UserLike | undefined => {
		const profile = getProfile();
		if (!user || !isEnabled(profile) || !isSelf(user)) return user;

		const patch: Record<string, unknown> = {};
		if (profile.globalName) {
			patch.globalName = profile.globalName;
			patch.global_name = profile.globalName;
		}
		if (profile.username) {
			patch.username = profile.username;
			patch.discriminator = "0";
		}
		if (profile.accentColor != null) {
			patch.accentColor = profile.accentColor;
			patch.accent_color = profile.accentColor;
		}
		if (profile.themeColors) {
			patch.themeColors = profile.themeColors;
			patch.theme_colors = profile.themeColors;
		}
		if (hasSpoofedNitro(profile)) {
			// Spoofed Nitro badges imply Nitro for entitlement checks.
			patch.premiumType = 2;
			patch.premium_type = 2;
		}
		if (Object.keys(patch).length === 0) return user;
		return createOverlay(user, patch);
	};

	// --------------------------------------------------------------- user store
	cleanup(
		getStore("UserStore", store => {
			const userStore = store as unknown as UserStoreLike;
			cleanup(after(userStore, "getCurrentUser", ret => mergeUser(ret)));
			cleanup(after(userStore, "getUser", ret => mergeUser(ret)));
		}),
	);

	// ------------------------------------------------------------------- avatar
	cleanup(
		getModules(
			withProps<AvatarUtils>("getUserAvatarURL", "getUserAvatarSource"),
			module => {
				if (typeof module.getUserAvatarURL === "function") {
					cleanup(
						instead(module, "getUserAvatarURL", function (args, original) {
							const profile = getProfile();
							const avatarUrl = isEnabled(profile)
								? profile.avatarUrl
								: null;
							if (avatarUrl && isSelf(args[0]))
								return avatarUrl;
							return Reflect.apply(original, this, args);
						}),
					);
				}
				if (typeof module.getUserAvatarSource === "function") {
					cleanup(
						instead(module, "getUserAvatarSource", function (args, original) {
							const profile = getProfile();
							const avatarUrl = isEnabled(profile)
								? profile.avatarUrl
								: null;
							if (avatarUrl && isSelf(args[0]))
								return { uri: avatarUrl };
							return Reflect.apply(original, this, args);
						}),
					);
				}
			},
		),
	);

	// ------------------------------------------------------------ user profile
	cleanup(
		getStore("UserProfileStore", store => {
			const profileStore = store as unknown as UserProfileStoreLike;
			if (typeof profileStore.getUserProfile !== "function") return;

			const mergeProfile = (
				userProfile: UserProfileLike | null | undefined,
			): UserProfileLike | null | undefined => {
				const profile = getProfile();
				if (!userProfile || !isEnabled(profile)) return userProfile;
				if (!isSelf(userProfile)) return userProfile;

				const patch: Record<string, unknown> = {};
				if (profile.bio) patch.bio = profile.bio;
				if (profile.pronouns) patch.pronouns = profile.pronouns;
				if (profile.accentColor != null) {
					patch.accentColor = profile.accentColor;
					patch.accent_color = profile.accentColor;
				}
				if (profile.themeColors) {
					patch.themeColors = profile.themeColors;
					patch.theme_colors = profile.themeColors;
				}
				if (profile.bannerUrl) {
					const url = profile.bannerUrl;
					if (typeof userProfile.getBannerURL === "function") {
						patch.getBannerURL = () => url;
					}
					if (typeof userProfile.getPreviewBanner === "function") {
						patch.getPreviewBanner = () => url;
					}
					patch.banner = url;
				}

				const displayEntries = getDisplayNativeBadges(profile.badges);
				const nitroEntry = displayEntries.find(
					e => e.badgeType === "nitro",
				);
				if (nitroEntry) {
					const since = new Date(nitroEntry.sinceDate ?? Date.now());
					patch.premiumSince = since;
					patch.premium_since = since;
				}
				const boostEntry = displayEntries.find(
					e => e.badgeType === "boost",
				);
				if (boostEntry) {
					const since = new Date(boostEntry.sinceDate ?? Date.now());
					patch.premiumGuildSince = since;
					patch.premium_guild_since = since;
				}

				if (Object.keys(patch).length === 0) return userProfile;
				return createOverlay(userProfile, patch);
			};

			cleanup(after(profileStore, "getUserProfile", ret => mergeProfile(ret)));
		}),
	);

	// ----------------------------------------------------------- account date
	cleanup(
		getModules(
			withProps<Record<string, unknown>>("extractTimestamp"),
			module => {
				const utils = module as unknown as {
					extractTimestamp(id: string): number;
				};
				if (typeof utils.extractTimestamp !== "function") return;

				cleanup(
					instead(utils, "extractTimestamp", function (args, original) {
						const profile = getProfile();
						if (
							!isEnabled(profile) ||
							profile.accountDate == null ||
							String(args[0]) !== getCurrentUserId()
						) {
							return Reflect.apply(original, this, args);
						}
						return profile.accountDate;
					}),
				);
			},
		),
	);
}
