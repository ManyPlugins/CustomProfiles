/**
 * Badge patches.
 *
 * Custom badges ride Discord's own badge pipeline: entries are injected into
 * `useBadges` and `ProfileBadgeRows` props like any Discord badge, with the
 * badge's `icon` set to a sentinel derived from our entry id. The client
 * resolves badge icons through `getProfileBadgeIconUrl` / `getBadgeAssetFromCDN`,
 * so those are hooked to return our image URL for sentinels and the original
 * hash-based URL for everything else. No component patching, no name matching,
 * nothing minification-sensitive.
 *
 * The badge directory (`BadgeDirectoryStore`) is extended with catalog entries
 * for the custom badges, so they also show up in the badge directory and the
 * "Customize your badges" screen, and the six-badge display limit is lifted
 * while "Show all" is on.
 */

import { Stores, getStore } from "@valenced/discord/flux";
import { getModules } from "@valenced/modules/finders";
import { withName, withProps } from "@valenced/modules/finders/filters";
import { instead } from "@valenced/patcher";
import type { PluginApi } from "@valenced/plugins/types";
import {
	buildBadges,
	customBadgeId,
	isCustomBadgeId,
	isNativeBadge,
	mergeBadges,
	normalizeProfileData,
	type InjectedBadge,
	type Settings,
} from "../profile";

type UseBadges = (user: { userId: string } | null | undefined) => unknown[];

interface BadgeResolverModule {
	resolveProfileBadgeId(id: string): string | number | null;
	toProfileBadgeLegacyId(id: string | number): string;
}

interface BadgeNameModule {
	getBadgeName(id: string | number): string;
	getBadgeAssetFromCDN(icon: string): string;
}

interface BadgeIconUrlModule {
	getProfileBadgeIconUrl(icon: string): string;
}

interface BadgeFetcherModule {
	fetchBadge(...args: unknown[]): unknown;
	fetchBadgeSummary(...args: unknown[]): unknown;
}

interface BadgeDirectoryStore {
	getBadges(userId?: string): unknown[];
	getBadgeById(id: string | number, userId?: string): unknown;
	emitChange(): void;
}

interface PendingBadgesModule {
	setPendingBadgeDisplayOrder(order: (string | number)[]): void;
	setPendingBadgeVisibility(options: unknown): void;
}

interface UserStoreLike {
	getCurrentUser(): { id: string } | undefined;
}

interface BadgeLimitModule {
	MAX_DISPLAYED_PROFILE_BADGES: number;
}

export function setupBadgePatches(api: PluginApi<{ jsonStorage: Settings }>) {
	const { cleanup, jsonStorage, plugin } = api;

	const getProfile = () => normalizeProfileData(jsonStorage.cache?.profile);

	let currentUserId: string | undefined;
	cleanup(
		getStore("UserStore", store => {
			currentUserId = (
				store as unknown as UserStoreLike
			).getCurrentUser?.()?.id;
		}),
	);

	const getCurrentUserId = (): string | undefined => {
		if (currentUserId) return currentUserId;
		try {
			currentUserId = (
				Stores.UserStore as unknown as UserStoreLike | undefined
			)?.getCurrentUser?.()?.id;
		} catch {
			// Store not ready yet; badges don't merge until it is.
		}
		return currentUserId;
	};

	/** Sentinel icon -> image URL, for the client's icon-URL helpers. */
	const iconUrls = (): Map<string, string> => {
		const profile = getProfile();
		const urls = new Map<string, string>();
		if (!profile.enabled) return urls;
		for (const entry of profile.badges) {
			if (isNativeBadge(entry) || !entry.image) continue;
			urls.set(customBadgeId(entry.id), entry.image);
		}
		return urls;
	};

	/** Badge entries merged into Discord's lists, or null to skip. */
	const badgeEntriesFor = (
		userId: string | undefined,
	): { entries: InjectedBadge[]; custom: InjectedBadge[] } | null => {
		const profile = getProfile();
		if (!userId || userId !== getCurrentUserId()) return null;
		if (!profile.enabled) return null;
		const { native, custom } = buildBadges(profile);
		const entries = [...native, ...custom];
		return entries.length ? { entries, custom } : null;
	};

	// ------------------------------------------------------------- useBadges
	const insteadUseBadges = (args: unknown[], original: unknown): unknown[] => {
		const result = Reflect.apply(
			original as (...a: unknown[]) => unknown,
			undefined,
			args,
		);
		const user = args[0] as { userId?: string } | null | undefined;
		const userId = user?.userId ?? getCurrentUserId();
		if (!userId || userId !== getCurrentUserId() || !Array.isArray(result)) {
			return result as unknown[];
		}

		const badges = badgeEntriesFor(userId);
		if (!badges) return result as unknown[];

		const nativeIds = new Set(
			badges.entries
				.filter(badge => !isCustomBadgeId(badge.id))
				.map(badge => badge.id),
		);
		return mergeBadges(
			result as Record<string, unknown>[],
			badges.entries,
			nativeIds,
		);
	};

	cleanup(
		getModules(
			withName<UseBadges>("useBadges"),
			module => {
				if (!("default" in module) || typeof module.default !== "function")
					return;
				cleanup(
					instead(module, "default", function (args, original) {
						return insteadUseBadges(args, original);
					}),
				);
			},
			{ returnNamespace: true, max: Infinity },
		),
	);

	// ------------------------------------------------- custom badge rendering
	//
	// Custom badges need no component patch at all: they ride the normal badge
	// pipeline (above) with a sentinel icon, and the icon-URL hooks below turn
	// that sentinel into our image URL wherever Discord renders it — profile
	// rows, badge directory, customize screen.

	// ------------------------------------------------------ icon URL helpers
	// Everything that renders a badge icon funnels through one of these, so a
	// sentinel icon resolves to our image and real hashes resolve as before.
	cleanup(
		getModules(
			withProps<BadgeIconUrlModule>("getProfileBadgeIconUrl"),
			module => {
				cleanup(
					instead(module, "getProfileBadgeIconUrl", function (args, original) {
						const custom = iconUrls().get(args[0] as string);
						return custom ?? Reflect.apply(original, this, args);
					}),
				);
			},
			{ max: 2 },
		),
	);

	cleanup(
		getModules(
			withProps<BadgeNameModule>("getBadgeName", "getBadgeAssetFromCDN"),
			module => {
				cleanup(
					instead(module, "getBadgeAssetFromCDN", function (args, original) {
						const custom = iconUrls().get(args[0] as string);
						return custom ?? Reflect.apply(original, this, args);
					}),
				);
			},
			{ max: 2 },
		),
	);

	// ------------------------------------------------------- badge directory
	const catalogFor = (userId: string | undefined) => {
		const badges = badgeEntriesFor(userId);
		if (!badges) return [];
		return badges.custom.map(badge => ({
			badge_id: badge.id,
			// Sentinel icon: the URL hooks resolve it to our image wherever the
			// directory renders icons through them.
			icon: badge.id,
			name: badge.description,
			info_label: badge.description,
			description: badge.description,
			owned: true,
			hidden: false,
			simple_icon_raster_url: badge.iconSrc,
			complex_icon_static_url: badge.iconSrc,
			tiers: [],
			current_tier: null,
			next_tier: null,
			requirements: [],
		}));
	};

	cleanup(
		getStore<BadgeDirectoryStore>("BadgeDirectoryStore", directory => {
			cleanup(
				instead(directory, "getBadges", function (args, original) {
					const result = Reflect.apply(original, this, args);
					const userId = args[0] ?? getCurrentUserId();
					if (userId !== getCurrentUserId() || !Array.isArray(result)) {
						return result;
					}
					const custom = catalogFor(userId);
					const native = result.filter(
						value =>
							!(
								value &&
								typeof value === "object" &&
								isCustomBadgeId((value as { badge_id?: unknown }).badge_id)
							),
					);
					return custom.length ? [...native, ...custom] : native;
				}),
			);
			cleanup(
				instead(directory, "getBadgeById", function (args, original) {
					if (!isCustomBadgeId(args[0])) {
						return Reflect.apply(original, this, args);
					}
					const userId = args[1] ?? getCurrentUserId();
					if (userId !== getCurrentUserId()) return undefined;
					return catalogFor(userId).find(
						badge => badge.badge_id === args[0],
					);
				}),
			);
			cleanup(jsonStorage.subscribe(() => directory.emitChange()));
		}),
	);

	// ------------------------------------------- badge helper pass-throughs
	cleanup(
		getModules(
			withProps<BadgeResolverModule>(
				"resolveProfileBadgeId",
				"toProfileBadgeLegacyId",
			),
			module => {
				for (const method of [
					"resolveProfileBadgeId",
					"toProfileBadgeLegacyId",
				] as const) {
					cleanup(
						instead(module, method, function (args, original) {
							return isCustomBadgeId(args[0])
								? args[0]
								: Reflect.apply(original, this, args);
						}),
					);
				}
			},
		),
	);

	cleanup(
		getModules(
			withProps<BadgeNameModule>("getBadgeName", "getBadgeAssetFromCDN"),
			module => {
				cleanup(
					instead(module, "getBadgeName", function (args, original) {
						return isCustomBadgeId(args[0])
							? args[0]
							: Reflect.apply(original, this, args);
					}),
				);
			},
		),
	);

	cleanup(
		getModules(
			withProps<BadgeFetcherModule>("fetchBadge", "fetchBadgeSummary"),
			module => {
				for (const method of ["fetchBadge", "fetchBadgeSummary"] as const) {
					cleanup(
						instead(module, method, function (args, original) {
							return isCustomBadgeId(args[0])
								? Promise.resolve()
								: Reflect.apply(original, this, args);
						}),
					);
				}
			},
		),
	);

	// Reordering / hiding in "Customize your badges" must not choke on our ids.
	cleanup(
		getModules(
			withProps<PendingBadgesModule>(
				"setPendingBadgeDisplayOrder",
				"setPendingBadgeVisibility",
			),
			module => {
				cleanup(
					instead(
						module,
						"setPendingBadgeDisplayOrder",
						function (args, original) {
							const order = args[0];
							if (
								!Array.isArray(order) ||
								!order.some(id => isCustomBadgeId(id))
							) {
								return Reflect.apply(original, this, args);
							}
							return undefined;
						},
					),
				);
				cleanup(
					instead(
						module,
						"setPendingBadgeVisibility",
						function (args, original) {
							const options = args[0];
							if (
								!options ||
								typeof options !== "object" ||
								!isCustomBadgeId((options as { badgeId?: unknown }).badgeId)
							) {
								return Reflect.apply(original, this, args);
							}
							return undefined;
						},
					),
				);
			},
		),
	);

	// ------------------------------------------------------ badge count limit
	if (jsonStorage.cache?.showAll ?? true) {
		cleanup(
			getModules(
				withProps<BadgeLimitModule>("MAX_DISPLAYED_PROFILE_BADGES"),
				module => {
					const descriptor = Object.getOwnPropertyDescriptor(
						module,
						"MAX_DISPLAYED_PROFILE_BADGES",
					);
					if (!descriptor || descriptor.configurable === false) {
						plugin.reportError(
							new Error(
								"[CustomProfiles] badge limit cannot be raised on this Discord version",
							),
						);
						return;
					}
					Object.defineProperty(module, "MAX_DISPLAYED_PROFILE_BADGES", {
						configurable: true,
						enumerable: descriptor.enumerable,
						get: () => Number.MAX_SAFE_INTEGER,
					});
					cleanup(() =>
						Object.defineProperty(
							module,
							"MAX_DISPLAYED_PROFILE_BADGES",
							descriptor,
						),
					);
				},
				{ max: 2 },
			),
		);
	}
}