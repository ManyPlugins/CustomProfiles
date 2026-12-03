/**
 * Badge patches.
 *
 * Custom badges try to ride Discord's own badge pipeline: entries are injected
 * into `useBadges` with the icon set to a sentinel derived from our entry id,
 * and the icon-URL helpers (`getProfileBadgeIconUrl`, `getBadgeAssetFromCDN`)
 * are hooked to map the sentinel to the real image URL. Discord then renders
 * the badge itself, exactly like a native one.
 *
 * As a second path, `ProfileBadgeRows` is hooked through `insteadJSX` and its
 * rendered children are walked to hand sentinel badges their image `source`
 * directly — this works even when the rows build icon URLs inline, because it
 * matches elements structurally (badge props) rather than by function name,
 * which minified builds strip.
 *
 * The badge directory (`BadgeDirectoryStore`) gets catalog entries too, so the
 * badges also show in the badge directory and "Customize your badges".
 *
 * Every step records diagnostics, which surface in Discord's Debug Logs and in
 * the plugin's settings screen.
 */

import { Stores, getStore } from "@valenced/discord/flux";
import { getModules } from "@valenced/modules/finders";
import { withName, withProps } from "@valenced/modules/finders/filters";
import { instead } from "@valenced/patcher";
import { insteadJSX } from "@valenced/react/jsx-runtime";
import { cloneElement, isValidElement } from "react";
import type { FC, ReactElement, ReactNode } from "react";
import type { PluginApi } from "@valenced/plugins/types";
import {
	count,
	fail,
	log,
	note,
	setModule,
	sweepPending,
} from "../diagnostics";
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

interface ProfileBadgeRowsModule {
	ProfileBadgeRows: FC<Record<string, unknown>>;
	default?: unknown;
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

interface BadgeLimitModule {
	MAX_DISPLAYED_PROFILE_BADGES: number;
}

interface UserStoreLike {
	getCurrentUser(): { id: string } | undefined;
}

interface BadgeElementProps {
	id?: unknown;
	userId?: unknown;
	source?: unknown;
	label?: unknown;
	badgeSize?: unknown;
	[key: string]: unknown;
}

interface CustomBadge {
	id: string;
	label: string;
	source: { uri: string };
}

type AnyElement = ReactElement<Record<string, any>>;

/** Matches structurally: minified builds don't preserve `Function.name`. */
function isBadgeElement(node: ReactNode): node is AnyElement {
	if (!isValidElement(node) || typeof node.type !== "function") return false;
	const props = node.props as BadgeElementProps | null;
	return props != null && "badgeSize" in props && "userId" in props;
}

/** Copies an element tree, merging in the props the visitor returns. */
function mapElementTree(
	node: ReactNode,
	visit: (element: AnyElement) => Record<string, unknown> | undefined,
): ReactNode {
	if (Array.isArray(node)) {
		let changed = false;
		const next = node.map(child => {
			const mapped = mapElementTree(child, visit);
			if (mapped !== child) changed = true;
			return mapped;
		});
		return changed ? next : node;
	}

	if (!isValidElement(node)) return node;

	const element = node as AnyElement;
	const patch = visit(element);

	if (patch && "children" in patch) return cloneElement(element, patch);

	const { children } = element.props;
	const nextChildren =
		children === undefined ? children : mapElementTree(children, visit);

	if (!patch && nextChildren === children) return node;

	return cloneElement(
		element,
		nextChildren === children ? patch : { ...patch, children: nextChildren },
	);
}

const patchedComponents = new WeakMap<FC<any>, FC<any>>();

function patchRender(
	Component: FC<any>,
	patch: (rendered: ReactNode, props: Record<string, unknown>) => ReactNode,
): FC<any> {
	const cached = patchedComponents.get(Component);
	if (cached) return cached;

	const Patched: FC<any> = props => {
		const rendered = Component(props);
		return rendered instanceof Promise
			? rendered.then(node => patch(node, props))
			: patch(rendered, props);
	};

	Object.defineProperty(Patched, "name", {
		value: `Patched(${Component.name || "Component"})`,
	});

	patchedComponents.set(Component, Patched);
	return Patched;
}

export function setupBadgePatches(api: PluginApi<{ jsonStorage: Settings }>) {
	const { cleanup, jsonStorage } = api;

	const getProfile = () => normalizeProfileData(jsonStorage.cache?.profile);

	// Register every patch point up front so the sweep can report the ones
	// this Discord build never provides.
	for (const name of [
		"useBadges",
		"ProfileBadgeRows",
		"getProfileBadgeIconUrl",
		"getBadgeAssetFromCDN",
		"BadgeDirectoryStore",
		"badgeResolvers",
		"badgeFetchers",
		"badgeCustomize",
		"badgeLimit",
	])
		setModule(name, "pending");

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

	/** Sentinel icon -> image URL for the client's icon-URL helpers. */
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

	const resolveSentinel = (icon: unknown): string | undefined =>
		typeof icon === "string" ? iconUrls().get(icon) : undefined;

	/** Badge entries to merge for a user, or null to leave Discord's alone. */
	const badgeEntriesFor = (
		userId: string | undefined,
	): InjectedBadge[] | null => {
		const profile = getProfile();
		if (!userId || userId !== getCurrentUserId()) return null;
		if (!profile.enabled) return null;
		const { native, custom } = buildBadges(profile);
		const entries = [...native, ...custom];
		return entries.length ? entries : null;
	};

	const describeEntries = (entries: InjectedBadge[]): string => {
		const custom = entries.filter(entry => isCustomBadgeId(entry.id));
		return `${entries.length - custom.length} native, ${custom.length} custom`;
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

		const entries = badgeEntriesFor(userId);
		if (!entries) return result as unknown[];

		const nativeIds = new Set(
			entries.filter(entry => !isCustomBadgeId(entry.id)).map(e => e.id),
		);
		const merged = mergeBadges(
			result as Record<string, unknown>[],
			entries,
			nativeIds,
		);
		count("merges");
		count("customInjected", entries.filter(e => isCustomBadgeId(e.id)).length);
		note("lastMerge", `${describeEntries(entries)} -> ${merged.length} shown`);
		log(`useBadges merge: ${describeEntries(entries)}`);
		return merged;
	};

	const useBadgesLookup = getModules(
		withName<UseBadges>("useBadges"),
		module => {
			if (!("default" in module) || typeof module.default !== "function") return;
			setModule("useBadges", "found");
			log("useBadges module found, hooking");
			cleanup(
				instead(module, "default", function (args, original) {
					return insteadUseBadges(args, original);
				}),
			);
		},
		{ returnNamespace: true, max: Infinity },
	);
	cleanup(useBadgesLookup);

	// After a grace period, any patch point still pending is missing on this
	// build — that is what the diagnostics panel reports.
	const sweep = setTimeout(sweepPending, 60_000);
	cleanup(() => clearTimeout(sweep));

	// ------------------------------------------------ badge rows source fix
	//
	// Two jobs on the rendered rows, matched structurally (minified builds
	// strip Function.name):
	//   1. sentinel badges that already reached the rows get their image source
	//      fixed (covers the data path working but icons resolving to nothing);
	//   2. if no sentinel reached the rows at all but badge elements exist,
	//      clone them with our image source and label (covers the data hook
	//      being absent on this build).
	cleanup(
		getModules(
			withProps<ProfileBadgeRowsModule>("ProfileBadgeRows"),
			module => {
				setModule("ProfileBadgeRows", "found");
				log("ProfileBadgeRows module found, hooking render");

				const hook = (component: FC<Record<string, unknown>>) => {
					cleanup(
						insteadJSX(component, ([_type, props, key], jsx) =>
							jsx(
								patchRender(component, (rendered, rowsProps) =>
									fixRowBadges(rendered, rowsProps),
								),
								(props ?? {}) as Record<string, unknown>,
								key,
							),
						),
					);
				};

				hook(module.ProfileBadgeRows);
				// The render site may hold the default export instead.
				if (
					typeof module.default === "function" &&
					module.default !== module.ProfileBadgeRows
				) {
					hook(module.default as FC<Record<string, unknown>>);
				}
			},
			{ max: 1 },
		),
	);

	/** Walks rendered badge rows and fixes or injects our custom badges. */
	function fixRowBadges(
		rendered: ReactNode,
		rowsProps: Record<string, unknown>,
	): ReactNode {
		const urls = iconUrls();
		if (!urls.size) return rendered;

		const userId =
			typeof rowsProps.userId === "string" ? rowsProps.userId : undefined;

		const customBadges: CustomBadge[] = [];
		for (const [id, uri] of urls) {
			customBadges.push({ id, label: labelFor(id), source: { uri } });
		}
		if (!customBadges.length) return rendered;

		let sawBadgeElement = false;
		let sawSentinel = false;
		const fixed = mapElementTree(rendered, element => {
			const badgeProps = element.props as BadgeElementProps;
			if (!isBadgeElement(element)) return undefined;
			sawBadgeElement = true;
			if (!isCustomBadgeId(badgeProps.id)) return undefined;
			sawSentinel = true;
			const url = urls.get(badgeProps.id as string);
			if (!url) return undefined;
			count("sentinelHits");
			note("lastSentinel", `row:${badgeProps.id} -> ${url}`);
			log(`row source fix: ${badgeProps.id}`);
			return { source: { uri: url } };
		});

		if (sawSentinel || !sawBadgeElement) {
			note("lastMerge", sawSentinel ? "row: source fixed" : "row: no badges");
			return fixed;
		}

		// The data path never delivered our badges, but the rows do render
		// badge elements: clone one and give it our image and label.
		const injected = customBadges.map(badge =>
			cloneElement(findTemplate(fixed)!, {
				key: `customprofiles-${badge.id}`,
				id: badge.id,
				label: badge.label,
				source: badge.source,
			}),
		);
		note("lastMerge", `row: injected ${injected.length}`);
		log(`row injection: ${injected.length} badge(s) for ${userId ?? "?"}`);
		return mapElementTree(fixed, element => {
			const children = element.props.children;
			if (!Array.isArray(children)) return undefined;
			if (!children.some(child => isBadgeElement(child))) return undefined;
			return {
				children: [
					...children.filter(
						child =>
							!isBadgeElement(child) || !isCustomBadgeId(child.props.id),
					),
					...injected,
				],
			};
		});
	}

	/** First rendered badge element, used as the clone template. */
	function findTemplate(node: ReactNode): AnyElement | undefined {
		if (Array.isArray(node)) {
			for (const child of node) {
				const found = findTemplate(child);
				if (found) return found;
			}
			return undefined;
		}
		if (!isValidElement(node)) return undefined;
		if (isBadgeElement(node)) return node as AnyElement;
		const { children } = (node as AnyElement).props;
		return findTemplate(children as ReactNode);
	}

	/** Tooltip text for a sentinel id, from the matching profile entry. */
	function labelFor(sentinel: string): string {
		const profile = getProfile();
		for (const entry of profile.badges) {
			if (isNativeBadge(entry)) continue;
			if (customBadgeId(entry.id) === sentinel) {
				return entry.description || entry.name;
			}
		}
		return sentinel;
	}

	// ------------------------------------------------------ icon URL helpers
	cleanup(
		getModules(
			withProps<BadgeIconUrlModule>("getProfileBadgeIconUrl"),
			module => {
				setModule("getProfileBadgeIconUrl", "found");
				cleanup(
					instead(module, "getProfileBadgeIconUrl", function (args, original) {
						const custom = resolveSentinel(args[0]);
						if (custom) {
							count("sentinelHits");
							note("lastSentinel", `url:${args[0]} -> ${custom}`);
							log(`getProfileBadgeIconUrl(${args[0]}) -> custom image`);
							return custom;
						}
						return Reflect.apply(original, this, args);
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
				setModule("getBadgeAssetFromCDN", "found");
				cleanup(
					instead(module, "getBadgeAssetFromCDN", function (args, original) {
						const custom = resolveSentinel(args[0]);
						if (custom) {
							count("sentinelHits");
							note("lastSentinel", `cdn:${args[0]} -> ${custom}`);
							log(`getBadgeAssetFromCDN(${args[0]}) -> custom image`);
							return custom;
						}
						return Reflect.apply(original, this, args);
					}),
				);
				cleanup(
					instead(module, "getBadgeName", function (args, original) {
						return isCustomBadgeId(args[0])
							? args[0]
							: Reflect.apply(original, this, args);
					}),
				);
			},
			{ max: 2 },
		),
	);

	// ------------------------------------------------------- badge directory
	const catalogFor = (userId: string | undefined) => {
		const entries = badgeEntriesFor(userId);
		if (!entries) return [];
		return entries
			.filter(entry => isCustomBadgeId(entry.id))
			.map(badge => ({
				badge_id: badge.id,
				// Sentinel icon: the URL hooks resolve it to our image wherever
				// the directory renders icons through them.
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
			setModule("BadgeDirectoryStore", "found");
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
					if (custom.length) count("catalogHits");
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
				setModule("badgeResolvers", "found");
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
			withProps<BadgeFetcherModule>("fetchBadge", "fetchBadgeSummary"),
			module => {
				setModule("badgeFetchers", "found");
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
				setModule("badgeCustomize", "found");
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
						setModule("badgeLimit", "failed");
						fail(
							"badge limit cannot be raised on this Discord version (descriptor not configurable)",
						);
						return;
					}
					setModule("badgeLimit", "found");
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