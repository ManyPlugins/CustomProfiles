/**
 * Profile data model, defaults and badge transforms.
 *
 * Mirrors the desktop plugin's model: entries are client-side only and never
 * leave the device (no sync API exists on mobile).
 */

import type { BadgeType } from "./badges";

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
}

export interface ProfileData {
	enabled: boolean;
	badges: BadgeEntry[];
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
	return Boolean(entry.discordBadgeId && entry.discordIcon);
}

export function customBadgeId(entryId: string): string {
	return `${CUSTOM_BADGE_PREFIX}${entryId}`;
}

export function isCustomBadgeId(id: unknown): id is string {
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
	const standard = nativeEntries.filter(e => e.badgeType === "standard");
	const nitro = pickHighestTier(
		nativeEntries.filter(e => e.badgeType === "nitro"),
		NITRO_TIER_ORDER,
	);
	const boost = pickHighestTier(
		nativeEntries.filter(e => e.badgeType === "boost"),
		BOOST_TIER_ORDER,
	);

	return [...standard, ...(nitro ? [nitro] : []), ...(boost ? [boost] : [])];
}

export function formatSinceDate(timestamp: number | null | undefined): string {
	if (timestamp == null) return "";
	return new Date(timestamp).toLocaleDateString("en-US", {
		month: "numeric",
		day: "numeric",
		year: "2-digit",
	});
}

function getSinceDescription(entry: BadgeEntry): string {
	const date = formatSinceDate(entry.sinceDate);
	if (!date) return "";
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
			description: badge.description,
			icon: badge.icon,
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
			description: entry.description || entry.name,
			icon: sentinel,
			iconSrc: entry.image,
			link: entry.link || undefined,
			position: entry.position,
		});
	}

	return { native, custom };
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
): T[] {
	const filtered = original.filter(
		badge =>
			typeof badge?.id !== "string"
			|| (!nativeIds.has(badge.id) && !isCustomBadgeId(badge.id)),
	);
	const start = injected.filter(b => b.position === "START");
	const end = injected.filter(b => b.position === "END");
	return [...start, ...filtered, ...end] as T[];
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
	if (!data || typeof data !== "object") return { ...DEFAULT_PROFILE };
	const profile = data as Partial<ProfileData>;
	return {
		enabled: profile.enabled ?? true,
		badges: Array.isArray(profile.badges)
			? profile.badges.map(badge => ({ ...badge }))
			: [],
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