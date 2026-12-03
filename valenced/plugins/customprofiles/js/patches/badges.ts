/**
 * Badge patches.
 *
 * Merges the configured badges into Discord's own badge list for the current
 * user, and teaches the client's badge helpers about our custom-id badges so
 * nothing crashes when a profile renders or a badge is tapped.
 *
 * Technique follows the Valenced community plugins (`global-badges`,
 * `fake-nitro`):
 * - `useBadges` is the hook Discord's profile UI reads badges from.
 * - `ProfileBadge` takes `source`/`label` props, so custom-icon badges are
 *   handed an image URL through a JSX-runtime hook.
 * - Badge helpers (`resolveProfileBadgeId`, `getBadgeName`, `fetchBadge`, ...)
 *   are guarded so custom ids pass through instead of throwing.
 */

import { Stores, getStore } from "@valenced/discord/flux";
import { getModules } from "@valenced/modules/finders";
import { withName, withProps } from "@valenced/modules/finders/filters";
import { before, instead } from "@valenced/patcher";
import { React, ReactJSXRuntime } from "@valenced/react";
import type { PluginApi } from "@valenced/plugins/types";
import {
	buildBadges,
	isCustomBadgeId,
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

interface BadgeFetcherModule {
	fetchBadge(...args: unknown[]): unknown;
	fetchBadgeSummary(...args: unknown[]): unknown;
}

interface UserStoreLike {
	getCurrentUser(): { id: string } | undefined;
}

interface CustomBadgeProps {
	id: string;
	userId: string;
	source: { uri: string };
	label: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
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

	const customProps = new Map<string, CustomBadgeProps>();

	/** Builds the merged badge list for the current user, or null to skip. */
	const injected = (): InjectedBadge[] | null => {
		const profile = getProfile();
		if (!profile.enabled || profile.badges.length === 0) return null;

		const userId = getCurrentUserId();
		if (!userId) return null;

		customProps.clear();
		const { native, custom } = buildBadges(profile);
		for (const badge of custom) {
			customProps.set(badge.id, {
				id: badge.id,
				userId,
				source: { uri: badge.iconSrc! },
				label: badge.description,
			});
		}
		return [...native, ...custom];
	};

	// ---------------------------------------------------------------- useBadges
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

		const badges = injected();
		if (!badges) return result as unknown[];

		const nativeIds = new Set(
			badges.filter(badge => !badge.iconSrc).map(badge => badge.id),
		);
		return mergeBadges(
			result as Record<string, unknown>[],
			badges,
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
	function patchBadgeProps<Args extends [unknown, unknown?, ...unknown[]]>(
		args: Args,
	): Args {
		const component = args[0];
		const type = isRecord(component) ? component.type : component;
		const name = typeof type === "function" ? type.name : undefined;
		if (name !== "ProfileBadge") return args;

		const props = args[1];
		if (!isRecord(props) || typeof props.id !== "string") return args;
		if (!isCustomBadgeId(props.id)) return args;

		const custom = customProps.get(props.id);
		if (custom) args[1] = { ...props, ...custom };
		return args;
	}

	cleanup(
		before(ReactJSXRuntime, "jsx", patchBadgeProps),
		before(ReactJSXRuntime, "jsxs", patchBadgeProps),
		before(React, "createElement", patchBadgeProps),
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

	// ------------------------------------------------------ badge count limit
	if (jsonStorage.cache?.showAll ?? true) {
		cleanup(
			getModules(
				withProps<Record<string, unknown>>(
					"MAX_DISPLAYED_PROFILE_BADGES",
					"getProfileBadgeIconUrl",
				),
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
			),
		);
	}
}