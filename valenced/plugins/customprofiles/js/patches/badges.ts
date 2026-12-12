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
 * directly â€” this works even when the rows build icon URLs inline, because it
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
	buildBadgeCatalog,
	customBadgeId,
	getInjectedBadges,
	isCustomBadgeId,
	isNativeBadge,
	mergeBadges,
	normalizeProfileData,
	nativeBadgeFamily,
	orderBadges,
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
	if (!isValidElement(node) || (typeof node.type !== "function" && typeof node.type !== "object")) return false;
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

function patchRender(
	Component: FC<any>,
	patch: (rendered: ReactNode, props: Record<string, unknown>) => ReactNode,
	cache: WeakMap<FC<any>, FC<any>>,
): FC<any> {
	const cached = cache.get(Component);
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

	cache.set(Component, Patched);
	return Patched;
}

export function setupBadgePatches(api: PluginApi<{ jsonStorage: Settings }>) {
	const { cleanup, jsonStorage } = api;
	const patchedComponents = new WeakMap<FC<any>, FC<any>>();

	const getProfile = () => {
		const profile = normalizeProfileData(jsonStorage.cache?.profile);
		if (jsonStorage.cache?.enabled === false) profile.enabled = false;
		return profile;
	};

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

	let resolvingCurrentUser = false;
	const getCurrentUserId = (): string | undefined => {
		if (resolvingCurrentUser) return currentUserId;
		resolvingCurrentUser = true;
		try {
			currentUserId = (
				Stores.UserStore as unknown as UserStoreLike | undefined
			)?.getCurrentUser?.()?.id;
		} catch {
			// Store not ready yet; badges don't merge until it is.
		} finally {
			resolvingCurrentUser = false;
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

	const labelFor = (id: string): string =>
		getInjectedBadges(getProfile(), true).find(badge => badge.id === id)?.description ?? id;

	/** Badge entries to merge for a user, or null to leave Discord's alone. */
	const badgeEntriesFor = (
		userId: string | undefined,
		includeHidden = false,
	): InjectedBadge[] | null => {
		const profile = getProfile();
		if (!userId || userId !== getCurrentUserId()) return null;
		if (!profile.enabled) return null;
		const entries = getInjectedBadges(profile, includeHidden);
		return entries.length ? entries : null;
	};

	const userIdFrom = (value: unknown): string | undefined => {
		if (typeof value === "string") return value;
		if (!value || typeof value !== "object") return undefined;
		const props = value as { userId?: unknown; id?: unknown; user?: { id?: unknown } };
		const id = props.userId ?? props.user?.id ?? props.id;
		return typeof id === "string" ? id : undefined;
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
		const userId = userIdFrom(args[0]);
		if (!userId || userId !== getCurrentUserId() || !Array.isArray(result)) {
			return result as unknown[];
		}

		const entries = badgeEntriesFor(userId, true);
		if (!entries) return result as unknown[];

		const nativeIds = new Set(
			entries.filter(entry => !isCustomBadgeId(entry.id)).map(e => e.id),
		);
		const merged = mergeBadges(
			result as Record<string, unknown>[],
			entries,
			nativeIds,
			getProfile(),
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
	// Some builds expose the hook as a named export instead of a default.
	cleanup(getModules(withProps<{ useBadges: UseBadges }>("useBadges"), module => {
		setModule("useBadges", "found");
		cleanup(instead(module, "useBadges", function (args, original) {
			return insteadUseBadges(args, original);
		}));
	}));

	// After a grace period, any patch point still pending is missing on this
	// build â€” that is what the diagnostics panel reports.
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
									patchedComponents,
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
		const template = findTemplate(rendered);
		const userId = userIdFrom(rowsProps) ?? userIdFrom(template?.props);
		if (!userId || userId !== getCurrentUserId()) return rendered;
		const entries = badgeEntriesFor(userId);
		if (!entries?.length) return rendered;
		const urls = new Map(entries.filter(badge => badge.iconSrc).map(badge => [badge.id, badge.iconSrc!]));

		const customBadges: CustomBadge[] = [];
		for (const [id, uri] of urls) {
			const badge = entries.find(entry => entry.id === id)!;
			customBadges.push({ id, label: badge.description, source: { uri } });
		}
		if (!customBadges.length) return rendered;

		let sawBadgeElement = false;
		const renderedIds = new Set<string>();
		const fixed = mapElementTree(rendered, element => {
			const badgeProps = element.props as BadgeElementProps;
			if (!isBadgeElement(element)) return undefined;
			sawBadgeElement = true;
			if (typeof badgeProps.id !== "string") return undefined;
			renderedIds.add(badgeProps.id);
			const url = urls.get(badgeProps.id as string);
			if (!url) return undefined;
			count("sentinelHits");
			note("lastSentinel", `row:${badgeProps.id} -> ${url}`);
			log(`row source fix: ${badgeProps.id}`);
			return { source: { uri: url } };
		});

		const missing = customBadges.filter(badge => !renderedIds.has(badge.id));
		if (!missing.length || !sawBadgeElement) {
			note("lastMerge", renderedIds.size ? "row: source fixed" : "row: no badges");
			return fixed;
		}

		// The data path never delivered our badges, but the rows do render
		// badge elements: clone one and give it our image and label.
		const injected = missing.map(badge =>
			cloneElement(findTemplate(fixed)!, {
				key: `customprofiles-${badge.id}`,
				id: badge.id,
				userId,
				label: badge.label,
				source: badge.source,
			}),
		);
		note("lastMerge", `row: injected ${injected.length}`);
		log(`row injection: ${injected.length} badge(s) for ${userId ?? "?"}`);
		let injectedOnce = false;
		return mapElementTree(fixed, element => {
			if (injectedOnce) return undefined;
			const children = element.props.children;
			if (!Array.isArray(children)) return undefined;
			if (!children.some(child => isBadgeElement(child))) return undefined;
			injectedOnce = true;
			const start = injected.filter(node => entries.find(entry => entry.id === node.props.id)?.position === "START");
			const end = injected.filter(node => !start.includes(node));
			const combined = orderBadges([...start, ...children, ...end].map(node => ({
				node, id: isBadgeElement(node) ? node.props.id : undefined,
			})), getProfile()).map(row => row.node);
			return {
				children: combined,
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
						return iconUrls().has(String(args[0]))
							? labelFor(String(args[0]))
							: Reflect.apply(original, this, args);
					}),
				);
			},
			{ max: 2 },
		),
	);

	// ------------------------------------------------------- badge directory
	let originalCatalogFor: (userId?: string) => unknown[] = () => [];
	const catalogFor = (userId: string | undefined, nativeCatalog = originalCatalogFor(userId)) => {
		if (!badgeEntriesFor(userId, true)) return [];
		return buildBadgeCatalog(getProfile(), nativeCatalog);
	};
	const localBadgeFor = (id: unknown, userId = getCurrentUserId()) => {
		const catalog = catalogFor(userId);
		return catalog.find(badge => badge.badge_id === id)
			?? catalog.find(badge => badge.family != null && badge.family === nativeBadgeFamily(id));
	};

	cleanup(
		getStore<BadgeDirectoryStore>("BadgeDirectoryStore", directory => {
			setModule("BadgeDirectoryStore", "found");
			const originalGetBadges = directory.getBadges;
			originalCatalogFor = userId => typeof originalGetBadges === "function"
				? Reflect.apply(originalGetBadges, directory, [userId]) : [];
			cleanup(() => { originalCatalogFor = () => []; });
			if (typeof directory.getBadges === "function")
			cleanup(
				instead(directory, "getBadges", function (args, original) {
					const result = Reflect.apply(original, this, args);
					const userId = args[0] == null ? getCurrentUserId() : userIdFrom(args[0]);
					if (userId !== getCurrentUserId() || !Array.isArray(result)) {
						return result;
					}
					const custom = catalogFor(userId, result);
					const ids = new Set(custom.map(badge => badge.badge_id));
					const families = new Set(custom.map(badge => badge.family).filter(family => family != null));
					const native = result.filter(
						value =>
							!(
								value &&
								typeof value === "object" &&
								(isCustomBadgeId((value as { badge_id?: unknown }).badge_id)
									|| ids.has(String((value as { badge_id?: unknown }).badge_id))
									|| families.has(nativeBadgeFamily((value as { badge_id?: unknown }).badge_id) ?? ""))
							),
					);
					if (custom.length) count("catalogHits");
					return custom.length ? orderBadges([...native, ...custom].map(value => {
						const badge = value as Record<string, unknown> | null;
						return { value, id: badge && typeof badge === "object" ? badge.badge_id ?? badge.id : undefined };
					}), getProfile(), true).map(row => row.value) : result;
				}),
			);
			if (typeof directory.getBadgeById === "function") cleanup(
				instead(directory, "getBadgeById", function (args, original) {
					const userId = args[1] ?? getCurrentUserId();
					if (userId !== getCurrentUserId()) return Reflect.apply(original, this, args);
					return localBadgeFor(args[0], userId) ?? Reflect.apply(original, this, args);
				}),
			);
			cleanup(jsonStorage.subscribe(() => directory.emitChange?.()));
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
							return iconUrls().has(String(args[0]))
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
							if (!isCustomBadgeId(args[0])) return Reflect.apply(original, this, args);
							const userId = userIdFrom(args[1]) ?? getCurrentUserId();
							const local = localBadgeFor(args[0], userId);
							const family = Number(local?.family);
							if (Number.isInteger(family) && family >= 1 && family <= 23)
								return Reflect.apply(original, this, [family, ...args.slice(1)]);
							return Promise.resolve(local);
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
							if (!Array.isArray(order) || !order.some(id => localBadgeFor(id))) {
								return Reflect.apply(original, this, args);
							}
							const localOrder = order.map(id => String(localBadgeFor(id)?.badge_id ?? id));
							void jsonStorage.set({ profile: { ...getProfile(), badgeDisplayOrder: localOrder } });
							// Synthetic ids remain local; Discord only receives its own ids.
							const nativeOrder = order.filter(id => !isCustomBadgeId(id));
							Reflect.apply(original, this, [nativeOrder, ...args.slice(1)]);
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
							if (!options || typeof options !== "object") {
								return Reflect.apply(original, this, args);
							}
							const opts = options as Record<string, unknown>;
							const localBadge = localBadgeFor(opts.badgeId);
							const id = localBadge?.badge_id == null ? undefined : String(localBadge.badge_id);
							if (!id
								|| typeof opts.hidden !== "boolean") return Reflect.apply(original, this, args);
							const profile = getProfile();
							const hidden = new Set(profile.hiddenBadgeIds);
							if (opts.hidden) hidden.add(id); else hidden.delete(id);
							void jsonStorage.set({ profile: { ...profile, hiddenBadgeIds: [...hidden] } });
							if (!isCustomBadgeId(id)) {
								const clean = { ...opts };
								for (const key of ["reorderableBadgeIds", "hiddenBadgeIds"]) {
									if (Array.isArray(clean[key])) clean[key] = (clean[key] as unknown[]).filter(value => !isCustomBadgeId(value));
								}
								return Reflect.apply(original, this, [clean, ...args.slice(1)]);
							}
							return undefined;
						},
					),
				);
			},
		),
	);

	// ------------------------------------------------------ badge count limit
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
						get: () => getProfile().enabled && (jsonStorage.cache?.showAll ?? true)
							? Number.MAX_SAFE_INTEGER
							: descriptor.get ? descriptor.get.call(module) : descriptor.value,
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
