/**
 * Profile data model, defaults and badge transforms.
 *
 * Mirrors the desktop plugin's model: entries are client-side only and never
 * leave the device (no sync API exists on mobile).
 */

import { PRESETS, type BadgeType } from "./badges.ts";

export interface BadgeEntry {
	id: string;
	name: string;
	description: string;
	image: string;
	link: string;
	position: "START" | "END";
	discordBadgeId?: string;
	discordIcon?: string;
	badgeType?: BadgeType;
	sinceDate?: number | null;
	level?: number | null;
	appName?: string | null;
	statValue?: number;
	statMonths?: number;
	tooltipText?: string;
	unlockedAt?: number;
	rarity?: 1 | 2 | 3 | 5;
}

export interface ProfileData {
	enabled: boolean;
	badges: BadgeEntry[];
	/** Local order/visibility from Discord's badge customization screen. */
	badgeDisplayOrder: string[];
	hiddenBadgeIds: string[];
	accountDate: number | null;
	themeColors: [number, number] | null;
	bio: string | null;
	pronouns: string | null;
	bannerUrl: string | null;
	avatarUrl: string | null;
	accentColor: number | null;
	legacyUsername: string | null;
	globalName: string | null;
	username: string | null;
}

export interface SavedPreset {
	name: string;
	profile: ProfileData;
	savedAt: number;
}

export const DEFAULT_PROFILE: ProfileData = {
	enabled: true,
	badges: [],
	badgeDisplayOrder: [],
	hiddenBadgeIds: [],
	accountDate: null,
	themeColors: null,
	bio: null,
	pronouns: null,
	bannerUrl: null,
	avatarUrl: null,
	accentColor: null,
	legacyUsername: null,
	globalName: null,
	username: null,
};

export const DEFAULT_THEME: [number, number] = [0x5865f2, 0xeb459e];

/** Discord renders only the highest Nitro tenure badge at a time. */
export const NITRO_TIER_ORDER = [
	"premium_tenure_72_month_v2",
	"premium_tenure_60_month_v2",
	"premium_tenure_36_month_v2",
	"premium_tenure_24_month_v2",
	"premium_tenure_12_month_v2",
	"premium_tenure_6_month_v2",
	"premium_tenure_3_month_v2",
	"premium_tenure_1_month_v2",
	"premium",
] as const;

/** ...and only the highest boost tier badge. */
export const BOOST_TIER_ORDER = [
	"guild_booster_lvl9",
	"guild_booster_lvl8",
	"guild_booster_lvl7",
	"guild_booster_lvl6",
	"guild_booster_lvl5",
	"guild_booster_lvl4",
	"guild_booster_lvl3",
	"guild_booster_lvl2",
	"guild_booster_lvl1",
] as const;

/** Prefix for custom (iconSrc) badge ids so patches can recognise them. */
export const CUSTOM_BADGE_PREFIX = "customprofiles-";

export function isNativeBadge(entry: BadgeEntry): boolean {
	return typeof entry.discordBadgeId === "string" && entry.discordBadgeId.length > 0
		&& typeof entry.discordIcon === "string" && entry.discordIcon.length > 0;
}

/** Current badge catalogs use numeric family ids; profile payloads use legacy ids. */
export function nativeBadgeFamily(id: unknown): string | undefined {
	if (typeof id !== "string" && typeof id !== "number") return undefined;
	const value = String(id);
	if (value === "premium" || value.startsWith("premium_tenure_")) return "1";
	if (value.startsWith("guild_booster_")) return "12";
	if (value.startsWith("gifting_")) return "17";
	const families: Record<string, number> = {
		partner: 2, certified_moderator: 3, hypesquad: 4,
		hypesquad_house_1: 5, hypesquad_house_2: 6, hypesquad_house_3: 7,
		bug_hunter_level_1: 8, bug_hunter_level_2: 9, verified_developer: 10,
		early_supporter: 11, legacy_username: 13, quest_completed: 14,
		april_fools_2026: 15, orb_profile_badge: 16, account_age: 18,
		streaming: 19, game_time: 20, game_variety: 21, staff: 22,
		staff_hidden: 22, staff_personal: 22, orb_void: 23,
	};
	return String(families[value] ?? value);
}

function badgeFamily(entry: BadgeEntry): string | undefined {
	if (isNativeBadge(entry)) return nativeBadgeFamily(entry.discordBadgeId);
	if (entry.name.startsWith("Account Age:")) return "18";
	if (entry.name.startsWith("Streaming:")) return "19";
	if (entry.name.startsWith("Game Time:")) return "20";
	if (entry.name.startsWith("Game Variety:")) return "21";
	if (entry.name === "Nitro (New Look)") return "1";
	if (entry.badgeType === "orbs") return "16";
	return undefined;
}

export interface BadgeStatConfig {
	unit: "years" | "hours" | "games";
	label: string;
	noun: string;
	suffix: string;
	step: string;
}

export function getBadgeStatConfig(entry: BadgeEntry): BadgeStatConfig | undefined {
	const configs: Partial<Record<string, BadgeStatConfig>> = {
		"18": { unit: "years", label: "Account age (years)", noun: "year", suffix: "", step: entry.statMonths == null ? "any" : "1" },
		"19": { unit: "hours", label: "Hours streamed", noun: "hour", suffix: "streamed", step: "any" },
		"20": { unit: "hours", label: "Hours played", noun: "hour", suffix: "of games played", step: "any" },
		"21": { unit: "games", label: "Games played", noun: "game", suffix: "played", step: "1" },
	};
	return configs[badgeFamily(entry) ?? ""];
}

export function normalizeBadgeStatValue(entry: BadgeEntry, value: unknown): number | undefined {
	if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER) return;
	if (value === 0) return 0;
	const unit = getBadgeStatConfig(entry)?.unit;
	return unit === "games" || (unit === "years" && normalizeBadgeStatMonths(entry.statMonths) != null) ? Math.floor(value) : value;
}

export function normalizeBadgeStatMonths(value: unknown): number | undefined {
	if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 11) return value === 0 ? 0 : value;
}

function normalizeBadgeUnlockedAt(value: unknown): number | undefined {
	if (typeof value === "number" && Number.isFinite(value) && Math.abs(value) < 8.64e15) return value;
}

function normalizeBadgeRarity(value: unknown): BadgeEntry["rarity"] {
	if (value === 1 || value === 2 || value === 3 || value === 5) return value;
}

export function formatBadgeStat(entry: BadgeEntry): string | undefined {
	const config = getBadgeStatConfig(entry);
	const months = config?.unit === "years" ? normalizeBadgeStatMonths(entry.statMonths) : undefined;
	const value = normalizeBadgeStatValue(entry, entry.statValue) ?? (months != null ? 0 : undefined);
	if (!config || value == null) return;
	const amount = value.toLocaleString("en-US", { maximumFractionDigits: 20 });
	const label = `${amount} ${config.noun}${value === 1 ? "" : "s"}`;
	if (months != null) return `${label}, ${months} month${months === 1 ? "" : "s"}`;
	return config.suffix ? `${label} ${config.suffix}` : label;
}

export function customBadgeId(entryId: string): string {
	return `${CUSTOM_BADGE_PREFIX}${entryId}`;
}

export function badgeId(entry: BadgeEntry): string {
	return isNativeBadge(entry) ? entry.discordBadgeId! : customBadgeId(entry.id);
}

export function isCustomBadgeId(id: unknown): id is `${typeof CUSTOM_BADGE_PREFIX}${string}` {
	return typeof id === "string" && id.startsWith(CUSTOM_BADGE_PREFIX);
}

function pickHighestTier(
	entries: BadgeEntry[],
	order: readonly string[],
): BadgeEntry | undefined {
	for (const id of order) {
		const match = entries.find(e => e.discordBadgeId === id);
		if (match) return match;
	}
	return entries[0];
}

/** Native badges Discord can render itself, one per tenure/boost family. */
export function getDisplayNativeBadges(entries: BadgeEntry[]): BadgeEntry[] {
	const nativeEntries = entries.filter(isNativeBadge);
	const standard = nativeEntries.filter(e => e.badgeType !== "nitro" && e.badgeType !== "boost");
	const nitro = pickHighestTier(
		nativeEntries.filter(e => e.badgeType === "nitro"),
		NITRO_TIER_ORDER,
	);
	const boost = pickHighestTier(
		nativeEntries.filter(e => e.badgeType === "boost"),
		BOOST_TIER_ORDER,
	);

	const selected = new Set([...standard, ...(nitro ? [nitro] : []), ...(boost ? [boost] : [])]);
	const ids = new Set<string>();
	return nativeEntries.filter(entry => {
		if (!selected.has(entry) || ids.has(entry.discordBadgeId!)) return false;
		ids.add(entry.discordBadgeId!);
		return true;
	});
}

export function formatSinceDate(timestamp: number | null | undefined): string {
	if (timestamp == null || !Number.isFinite(timestamp)) return "";
	return new Date(timestamp).toLocaleDateString("en-US", {
		month: "numeric",
		day: "numeric",
		year: "2-digit",
	});
}

function getSinceDescription(entry: BadgeEntry): string {
	const date = formatSinceDate(entry.sinceDate);
	if (!date) return entry.description || entry.name;
	if (entry.badgeType === "nitro") return `Subscriber since ${date}`;
	if (entry.badgeType === "boost") return `Server boosting since ${date}`;
	return entry.description || entry.name;
}

/**
 * Badge payload as Discord's own badge list. `icon` is the badge-icons hash,
 * which the client resolves through its badge CDN helper.
 */
export function toNativeBadge(
	entry: BadgeEntry,
	legacyUsername: string | null,
): { id: string; description: string; icon: string; link?: string } {
	let description =
		entry.badgeType === "nitro" || entry.badgeType === "boost"
			? getSinceDescription(entry)
			: entry.description || entry.name;

	if (entry.discordBadgeId === "legacy_username" && legacyUsername) {
		description = `Originally known as ${legacyUsername}`;
	}
	description = entry.tooltipText ?? formatBadgeStat(entry) ?? description;

	return {
		id: entry.discordBadgeId!,
		description,
		icon: entry.discordIcon!,
		link:
			entry.badgeType === "nitro" || entry.badgeType === "boost"
				? undefined
				: entry.link || undefined,
	};
}

export interface InjectedBadge {
	id: string;
	family?: string;
	description: string;
	icon: string;
	iconSrc?: string;
	link?: string;
	position: "START" | "END";
}

/**
 * Builds the badge list merged into Discord's own for a profile:
 * native badges (rendered by Discord) plus custom-icon badges (rendered by
 * this plugin's `iconSrc` patch).
 */
export function buildBadges(profile: ProfileData): {
	native: InjectedBadge[];
	custom: InjectedBadge[];
} {
	const native: InjectedBadge[] = [];
	const custom: InjectedBadge[] = [];

	for (const entry of getDisplayNativeBadges(profile.badges)) {
		const badge = toNativeBadge(entry, profile.legacyUsername);
		native.push({
			id: badge.id,
			family: badgeFamily(entry),
			description: badge.description,
			icon: badge.icon,
			iconSrc: entry.image,
			link: badge.link,
			position: entry.position,
		});
	}

	for (const entry of profile.badges) {
		if (isNativeBadge(entry) || !entry.image) continue;
		// The icon is a sentinel the icon-URL hooks resolve to the real image;
		// Discord itself maps icon hashes to URLs, so this rides its pipeline.
		const sentinel = customBadgeId(entry.id);
		custom.push({
			id: sentinel,
			family: badgeFamily(entry),
			description: entry.tooltipText ?? formatBadgeStat(entry) ?? (entry.description || entry.name),
			icon: sentinel,
			iconSrc: entry.image,
			link: entry.link || undefined,
			position: entry.position,
		});
	}

	return { native, custom };
}

/** Keep native/custom entries interleaved in the order picked in settings. */
export function getInjectedBadges(profile: ProfileData, includeHidden = false): InjectedBadge[] {
	const { native, custom } = buildBadges(profile);
	const byId = new Map([...native, ...custom].map(badge => [badge.id, badge]));
	const entries: InjectedBadge[] = [];
	const seen = new Set<string>();
	for (const entry of profile.badges) {
		const id = badgeId(entry);
		const badge = byId.get(id);
		if (!badge || seen.has(id)) continue;
		seen.add(id);
		entries.push(badge);
	}
	return orderBadges(entries, profile, includeHidden);
}

/** Native directory metadata varies across Discord versions. */
export interface BadgeCatalogTier extends Record<string, unknown> {
	key?: string | number;
	name?: string;
	description?: string;
	simple_icon_url?: string;
	simple_icon_raster_url?: string;
	complex_icon_static_url?: string;
	complex_icon_animated_url?: string;
}

export interface BadgeCatalogEntry extends Record<string, unknown> {
	id?: string | number;
	badge_id?: string | number;
	family?: string;
	name?: string;
	description?: string;
	info_label?: string;
	simple_icon_url?: string;
	simple_icon_raster_url?: string;
	complex_icon_static_url?: string;
	complex_icon_animated_url?: string;
	current_tier?: string | number | null;
	next_tier?: string | number | null;
	tiers?: BadgeCatalogTier[];
	owned?: boolean;
	hidden?: boolean;
	is_earnable?: boolean;
	requirements?: unknown[];
}

function catalogEntry(value: unknown): value is BadgeCatalogEntry {
	return value != null && typeof value === "object";
}

function badgeTitle(entry: BadgeEntry): { name: string; tierName?: string } {
	const colon = entry.name.indexOf(":");
	if (colon > 0 && ["18", "19", "20", "21"].includes(badgeFamily(entry) ?? "")) {
		return { name: entry.name.slice(0, colon), tierName: entry.name.slice(colon + 1).trim() };
	}
	if (entry.badgeType === "nitro") {
		const tierName = /^Nitro (\w+) \(/.exec(entry.name)?.[1];
		return { name: "Nitro", tierName };
	}
	return { name: entry.name };
}

function sameBadgeImage(left: unknown, right: unknown): boolean {
	if (typeof left !== "string" || typeof right !== "string" || !left || !right) return false;
	const filename = (value: string) => value.split(/[?#]/)[0].split("/").pop();
	return filename(left) === filename(right);
}

function activityLabel(entry: BadgeEntry): string {
	const family = badgeFamily(entry);
	const amount = entry.description.match(/[0-9][0-9,]*(?:\.[0-9]+)?\+?/)?.[0];
	if (!amount) return entry.description || entry.name;
	if (family === "21") return amount + " games played";
	if (family === "20") return amount + " hours played";
	if (family === "19") return amount + " hours streamed";
	return entry.description || entry.name;
}

function matchesTier(tier: BadgeCatalogTier, entry: BadgeEntry, tierName?: string): boolean {
	if ([tier.simple_icon_url, tier.simple_icon_raster_url].some(image => sameBadgeImage(image, entry.image))) return true;
	if (!tierName) return false;
	const normalized = tierName.toLowerCase().replace(/[^a-z0-9]/g, "");
	return [tier.name, tier.key].some(value => typeof value === "string"
		&& value.toLowerCase().replace(/[^a-z0-9]/g, "") === normalized);
}

/** Catalog cards inherit Discord's real descriptions and artwork when available. */
export function buildBadgeCatalog(profile: ProfileData, nativeCatalog: unknown[] = []): BadgeCatalogEntry[] {
	const hidden = new Set(profile.hiddenBadgeIds);
	return getInjectedBadges(profile, true).map(badge => {
		const entry = profile.badges.find(entry => badgeId(entry) === badge.id)!;
		const title = badgeTitle(entry);
		const original = nativeCatalog.filter(catalogEntry).find(value =>
			!isCustomBadgeId(value.badge_id)
			&& (value.badge_id === badge.id
				|| (badge.family != null && nativeBadgeFamily(value.badge_id) === badge.family)));
		const nativeTiers: BadgeCatalogTier[] = Array.isArray(original?.tiers) ? original.tiers.filter(catalogEntry) as BadgeCatalogTier[] : [];
		const selectedTier = nativeTiers.find(tier => matchesTier(tier, entry, title.tierName));
		const needsTier = Boolean(title.tierName);
		const fallbackTier: BadgeCatalogTier | undefined = needsTier && !selectedTier ? {
			key: badge.id,
			name: title.tierName,
			description: entry.description || badge.description,
			milestone_text: entry.description || badge.description,
			simple_icon_url: badge.iconSrc,
			simple_icon_raster_url: badge.iconSrc,
			complex_icon_static_url: badge.iconSrc,
			requirements: [],
		} : undefined;
		const tier = selectedTier ?? fallbackTier;
		const tiers = fallbackTier ? [...nativeTiers, fallbackTier] : nativeTiers;
		const selectedIndex = selectedTier ? nativeTiers.indexOf(selectedTier) : -1;
		const originalImageMatches = [original?.simple_icon_url, original?.simple_icon_raster_url]
			.some(image => sameBadgeImage(image, entry.image));
		const selectedIsCurrent = selectedTier?.key != null && selectedTier.key === original?.current_tier;
		const inheritState = selectedIsCurrent || originalImageMatches || (!needsTier && !nativeTiers.length);
		const useOriginalArt = inheritState;
		const metadata = { ...original };
		if (!inheritState) {
			delete metadata.stats;
			delete metadata.progress;
			delete metadata.obtained_at;
		}
		const statConfig = getBadgeStatConfig(entry);
		const months = statConfig?.unit === "years" ? normalizeBadgeStatMonths(entry.statMonths) : undefined;
		const statValue = normalizeBadgeStatValue(entry, entry.statValue) ?? (months != null ? 0 : undefined);
		if (statConfig && statValue != null) {
			const overrides = new Map([[statConfig.unit as string, statValue]]);
			if (months != null) overrides.set("months", months);
			const remaining = new Set(overrides.keys());
			const stats = Array.isArray(metadata.stats) ? metadata.stats : [];
			metadata.stats = stats.map(value => {
				if (!catalogEntry(value) || typeof value.unit !== "string" || !overrides.has(value.unit)) return value;
				remaining.delete(value.unit);
				return { ...value, value: overrides.get(value.unit) };
			});
			for (const unit of remaining) (metadata.stats as unknown[]).push({ unit, value: overrides.get(unit) });
			if (Array.isArray(metadata.progress)) {
				metadata.progress = metadata.progress.map(value => catalogEntry(value) && typeof value.unit === "string" && overrides.has(value.unit)
					? { ...value, current: overrides.get(value.unit) } : value);
			}
		}
		const unlockedAt = normalizeBadgeUnlockedAt(entry.unlockedAt);
		const presets = title.tierName ? PRESETS.flatMap(category => category.badges) : [];
		const preset = presets.find(value => value.name === entry.name) ?? presets.find(value => value.image === entry.image);
		const description = preset?.description === entry.description && typeof original?.description === "string"
			? original.description : tier?.description || (inheritState ? original?.description : undefined) || entry.description || badge.description;
		if (unlockedAt != null) {
			const date = new Date(unlockedAt).toISOString();
			metadata.obtained_at = date;
			if (tier?.key != null) metadata.tier_obtained_at = {
				...(catalogEntry(metadata.tier_obtained_at) ? metadata.tier_obtained_at : {}),
				[tier.key]: date,
			};
		}
		return {
			...metadata,
			id: badge.id,
			badge_id: badge.id,
			family: badge.family,
			icon: badge.icon,
			name: original?.name || title.name,
			info_label: entry.tooltipText ?? formatBadgeStat(entry) ?? (inheritState ? original?.info_label ?? "" : activityLabel(entry)),
			rarity: normalizeBadgeRarity(entry.rarity) ?? normalizeBadgeRarity(tier?.rarity) ?? original?.rarity ?? 1,
			description,
			owned: true,
			hidden: hidden.has(badge.id),
			is_earnable: original?.is_earnable ?? false,
			has_updates: false,
			simple_icon_url: tier?.simple_icon_url ?? badge.iconSrc,
			simple_icon_raster_url: tier?.simple_icon_raster_url ?? badge.iconSrc,
			complex_icon_static_url: tier?.complex_icon_static_url
				?? (useOriginalArt ? original?.complex_icon_static_url : undefined) ?? badge.iconSrc,
			complex_icon_animated_url: tier?.complex_icon_animated_url
				?? (useOriginalArt ? original?.complex_icon_animated_url : undefined),
			tiers: tiers.map((value, index) => ({
				...value, owned: value === fallbackTier || (selectedIndex >= 0 && index <= selectedIndex),
				...(value.key === tier?.key && entry.rarity != null ? { rarity: entry.rarity } : {}),
			})),
			current_tier: tier?.key ?? null,
			next_tier: selectedIndex >= 0 ? nativeTiers[selectedIndex + 1]?.key ?? null : null,
			requirements: original?.requirements ?? [],
		};
	});
}

export function orderBadges<T extends { id?: unknown }>(
	badges: T[], profile: ProfileData, includeHidden = false,
): T[] {
	const hidden = new Set(profile.hiddenBadgeIds);
	const order = new Map(profile.badgeDisplayOrder.map((id, i) => [id, i]));
	return badges
		.filter(badge => includeHidden || !hidden.has(String(badge.id)))
		.sort((a, b) => (order.get(String(a.id)) ?? Number.MAX_SAFE_INTEGER)
			- (order.get(String(b.id)) ?? Number.MAX_SAFE_INTEGER));
}

/**
 * Merges our badges into a list returned by Discord. Native badges keep their
 * real ids; duplicates are dropped, and every Nitro/boost native badge of
 * ours replaces Discord's own (only the highest tier is ever injected).
 */
export function mergeBadges<T extends Record<string, unknown>>(
	original: T[],
	injected: InjectedBadge[],
	nativeIds: Set<string>,
	profile?: ProfileData,
): T[] {
	const families = new Set(injected.map(badge => badge.family).filter(family => family != null));
	const filtered = original.filter(
		badge => !nativeIds.has(String(badge?.id)) && !isCustomBadgeId(badge?.id)
			&& !families.has(nativeBadgeFamily(badge?.id) ?? ""),
	);
	const start = injected.filter(b => b.position === "START");
	const end = injected.filter(b => b.position === "END");
	const result = [...start, ...filtered, ...end] as T[];
	return profile ? orderBadges(result, profile) : result;
}

export function isEnabled(profile: ProfileData | undefined): boolean {
	return profile?.enabled !== false;
}

/** Persisted plugin settings (jsonStorage payload). */
export interface Settings {
	/** Master toggle for every override. */
	enabled: boolean;
	/** Show every badge instead of Discord's first-six limit. */
	showAll: boolean;
	profile: ProfileData;
	presets: SavedPreset[];
}

export const DEFAULT_SETTINGS: Settings = {
	enabled: true,
	showAll: true,
	profile: { ...DEFAULT_PROFILE },
	presets: [],
};

/**
 * Small Proxy overlay, ported from the desktop plugin: returns `base` with
 * `patch` applied, leaving the original object untouched. Discord's user and
 * profile objects are class instances, so plain spreads break prototypes.
 */
export function createOverlay<T extends object>(
	base: T,
	patch: Record<string, unknown>,
): T {
	if (Object.keys(patch).length === 0) return base;

	return new Proxy(base, {
		get(target, prop) {
			if (
				typeof prop === "string" &&
				Object.prototype.hasOwnProperty.call(patch, prop)
			) {
				return patch[prop];
			}
			const desc = Reflect.getOwnPropertyDescriptor(target, prop);
			if (desc && !desc.configurable) {
				return desc.value ?? Reflect.get(target, prop, target);
			}
			const value = Reflect.get(target, prop, target);
			if (typeof value === "function") {
				const own = Reflect.getOwnPropertyDescriptor(target, prop);
				if (!own || own.configurable) return value.bind(target);
			}
			return value;
		},
		set(target, prop, value) {
			if (
				typeof prop === "string" &&
				Object.prototype.hasOwnProperty.call(patch, prop)
			) {
				patch[prop] = value;
				return true;
			}
			return Reflect.set(target, prop, value, target);
		},
		has(target, prop) {
			return prop in patch || prop in target;
		},
		ownKeys(target) {
			return [
				...new Set([...Reflect.ownKeys(target), ...Reflect.ownKeys(patch)]),
			];
		},
		getOwnPropertyDescriptor(target, prop) {
			if (
				typeof prop === "string" &&
				Object.prototype.hasOwnProperty.call(patch, prop)
			) {
				return {
					configurable: true,
					enumerable: true,
					writable: true,
					value: patch[prop],
				};
			}
			return Reflect.getOwnPropertyDescriptor(target, prop);
		},
	}) as T;
}

/** True when a spoofed Nitro badge is active (profile perks follow it). */
export function hasSpoofedNitro(profile: ProfileData): boolean {
	return getDisplayNativeBadges(profile.badges).some(
		e => e.badgeType === "nitro",
	);
}

/** Normalizes persisted JSON, tolerating older/partial payloads. */
export function normalizeProfileData(data: unknown): ProfileData {
	if (!data || typeof data !== "object") return { ...DEFAULT_PROFILE, badges: [], badgeDisplayOrder: [], hiddenBadgeIds: [] };
	const profile = data as Partial<ProfileData>;
	return {
		enabled: profile.enabled ?? true,
		badges: Array.isArray(profile.badges)
			? profile.badges.filter((badge): badge is BadgeEntry =>
				Boolean(badge && typeof badge === "object" && typeof badge.id === "string"
					&& typeof badge.name === "string" && typeof badge.image === "string"))
				.map(badge => {
					const ageTier = badge.name === "Account Age: Bud" || badge.name === "Account Age: Sapling"
						? PRESETS.flatMap(category => category.badges).find(value => value.name === badge.name) : undefined;
					const oldDescription = badge.name === "Account Age: Bud" ? "Having a Discord account for 3 years" : "Having a Discord account for 4 years";
					return {
						...badge,
						...(ageTier ? { image: ageTier.image, description: badge.description === oldDescription ? ageTier.description : badge.description } : {}),
						position: badge.position === "START" ? "START" : "END",
						statValue: normalizeBadgeStatValue(badge, badge.statValue),
						statMonths: getBadgeStatConfig(badge)?.unit === "years" ? normalizeBadgeStatMonths(badge.statMonths) : undefined,
						tooltipText: typeof badge.tooltipText === "string" ? badge.tooltipText : undefined,
						unlockedAt: normalizeBadgeUnlockedAt(badge.unlockedAt),
						rarity: normalizeBadgeRarity(badge.rarity),
					};
				})
			: [],
		badgeDisplayOrder: Array.isArray(profile.badgeDisplayOrder)
			? [...new Set(profile.badgeDisplayOrder.filter(id => typeof id === "string"))] : [],
		hiddenBadgeIds: Array.isArray(profile.hiddenBadgeIds)
			? [...new Set(profile.hiddenBadgeIds.filter(id => typeof id === "string"))] : [],
		accountDate: profile.accountDate ?? null,
		themeColors: profile.themeColors ?? null,
		bio: profile.bio ?? null,
		pronouns: profile.pronouns ?? null,
		bannerUrl: profile.bannerUrl ?? null,
		avatarUrl: profile.avatarUrl ?? null,
		accentColor: profile.accentColor ?? null,
		legacyUsername: profile.legacyUsername ?? null,
		globalName: profile.globalName ?? null,
		username: profile.username ?? null,
	};
}
