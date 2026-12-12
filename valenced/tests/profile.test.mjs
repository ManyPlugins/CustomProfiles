import assert from "node:assert/strict";
import test from "node:test";
import {
	DEFAULT_PROFILE,
	buildBadgeCatalog,
	customBadgeId,
	getInjectedBadges,
	formatBadgeStat,
	getBadgeStatConfig,
	mergeBadges,
	normalizeBadgeStatMonths,
	normalizeBadgeStatValue,
	normalizeProfileData,
	orderBadges,
} from "../plugins/customprofiles/js/profile.ts";
import { PRESETS } from "../plugins/customprofiles/js/badges.ts";

const native = (id, type = "standard") => ({
	id, name: id, description: id, image: `https://example.com/${id}.png`,
	discordBadgeId: id, discordIcon: id, badgeType: type, position: "END", link: "",
});
const custom = id => ({
	id, name: id, description: id, image: `https://example.com/${id}.svg`,
	badgeType: "standard", position: "END", link: "",
});
const profile = badges => normalizeProfileData({ ...DEFAULT_PROFILE, badges });

test("every preset supplies a profile image and a customization card", () => {
	for (const preset of PRESETS.flatMap(category => category.badges)) {
		const value = profile([{ ...preset, id: preset.name, link: preset.link ?? "", position: "END" }]);
		const [badge] = getInjectedBadges(value);
		const [card] = buildBadgeCatalog(value);
		assert.ok(badge, preset.name);
		assert.equal(badge.iconSrc, preset.image, preset.name);
		assert.equal(card.badge_id, badge.id, preset.name);
		assert.equal(card.simple_icon_url, preset.image, preset.name);
		assert.equal(card.simple_icon_raster_url, preset.image, preset.name);
		assert.equal(card.owned, true, preset.name);
	}
});

test("selected native and evolving badges preserve their interleaved order", () => {
	const value = profile([custom("seed"), native("staff"), custom("streaming")]);
	assert.deepEqual(getInjectedBadges(value).map(badge => badge.id), [customBadgeId("seed"), "staff", customBadgeId("streaming")]);
});

test("hidden badges remain available and marked hidden in customization", () => {
	const value = profile([custom("seed"), native("staff")]);
	value.hiddenBadgeIds = [customBadgeId("seed")];
	assert.deepEqual(getInjectedBadges(value).map(badge => badge.id), ["staff"]);
	assert.equal(buildBadgeCatalog(value).find(badge => badge.badge_id === customBadgeId("seed")).hidden, true);
	assert.equal(buildBadgeCatalog(value).length, 2);
});

test("customized order applies to real and custom profile badges", () => {
	const value = profile([custom("seed"), native("staff")]);
	value.badgeDisplayOrder = ["partner", "staff", customBadgeId("seed")];
	const injected = getInjectedBadges(value, true);
	const merged = mergeBadges([{ id: "partner" }], injected, new Set(["staff"]), value);
	assert.deepEqual(merged.map(badge => badge.id), ["partner", "staff", customBadgeId("seed")]);
	assert.deepEqual(orderBadges([...merged], value), merged);
});

test("highest selected Nitro and boost tiers replace existing tiers without duplicates", () => {
	const value = profile([
		native("premium_tenure_3_month_v2", "nitro"),
		native("premium_tenure_72_month_v2", "nitro"),
		native("guild_booster_lvl2", "boost"),
		native("guild_booster_lvl9", "boost"),
		native("staff"), native("staff"),
	]);
	const injected = getInjectedBadges(value);
	assert.deepEqual(injected.map(badge => badge.id), ["premium_tenure_72_month_v2", "guild_booster_lvl9", "staff"]);
	const original = [{ id: "premium" }, { id: "guild_booster_lvl5" }, { id: "staff" }, { id: "partner" }];
	const merged = mergeBadges(original, injected, new Set(injected.map(badge => badge.id)), value);
	assert.deepEqual(merged.map(badge => badge.id), ["partner", "premium_tenure_72_month_v2", "guild_booster_lvl9", "staff"]);
	assert.equal(original.length, 4);
});

test("legacy native entries still render and an absent since date keeps a tooltip", () => {
	const entry = native("premium", "nitro");
	entry.sinceDate = Number.NaN;
	assert.equal(getInjectedBadges(profile([entry]))[0].description, "premium");
	const oldEntry = native("staff");
	delete oldEntry.badgeType;
	assert.equal(getInjectedBadges(profile([oldEntry]))[0].id, "staff");
});

test("malformed imported badge rows are ignored and old data receives local defaults", () => {
	const value = normalizeProfileData({ badges: [null, 123, {}, custom("seed")], hiddenBadgeIds: [123, "staff", "staff"] });
	assert.equal(value.badges.length, 1);
	assert.deepEqual(value.hiddenBadgeIds, ["staff"]);
	assert.deepEqual(value.badgeDisplayOrder, []);
	assert.equal(value.badges[0].position, "END");
	const first = normalizeProfileData(null);
	first.badges.push(custom("one"));
	assert.equal(normalizeProfileData(null).badges.length, 0);
});

test("Gifting Icon and Gifting Legend use different IDs", () => {
	const general = PRESETS.flatMap(category => category.badges);
	assert.notEqual(general.find(badge => badge.name === "Gifting Icon").discordBadgeId,
		general.find(badge => badge.name === "Gifting Legend").discordBadgeId);
});

test("numeric Discord families are replaced by selected badge variants", () => {
	const value = profile([custom("seed"), native("guild_booster_lvl9", "boost"), native("staff")]);
	value.badges[0].name = "Account Age: Seed";
	const injected = getInjectedBadges(value);
	const original = [{ id: 18 }, { id: 12 }, { id: 22 }, { id: 2 }];
	const merged = mergeBadges(original, injected, new Set(injected.map(badge => badge.id)), value);
	assert.deepEqual(merged.map(badge => badge.id), [2, customBadgeId("seed"), "guild_booster_lvl9", "staff"]);
});

test("catalog details preserve Discord category metadata and the selected tier artwork", () => {
	const entry = { ...custom("primordial"), name: "Account Age: Primordial", description: "Having a Discord account for 10 years" };
	const value = profile([entry]);
	const seed = { key: "seed", name: "Seed", simple_icon_url: "https://example.com/seed.svg", complex_icon_static_url: "https://example.com/seed-detail.png", requirements: [{ threshold: 1 }] };
	const primordial = { key: "primordial", name: "Primordial", description: "Ten years on Discord", simple_icon_url: entry.image, simple_icon_raster_url: "https://example.com/primordial.png", complex_icon_static_url: "https://example.com/primordial-detail.svg", complex_icon_animated_url: "https://example.com/primordial-detail.webp", requirements: [{ threshold: 10 }] };
	const original = { badge_id: 18, name: "Account Age", description: "Your time on Discord", info_label: "Member since", rarity: 3, owned: false, is_earnable: true, tiers: [seed, primordial], current_tier: "seed", requirements: [{ type: "account_age" }], extra_native_field: "retained" };
	const [card] = buildBadgeCatalog(value, [original]);
	assert.equal(card.name, "Account Age");
	assert.equal(card.info_label, entry.description);
	assert.equal(card.description, "Ten years on Discord");
	assert.equal(card.rarity, 3);
	assert.equal(card.extra_native_field, "retained");
	assert.equal(card.complex_icon_static_url, primordial.complex_icon_static_url);
	assert.equal(card.complex_icon_animated_url, primordial.complex_icon_animated_url);
	assert.equal(card.simple_icon_raster_url, primordial.simple_icon_raster_url);
	assert.equal(card.current_tier, "primordial");
	assert.equal(card.next_tier, null);
	assert.deepEqual(card.tiers, [{ ...seed, owned: true }, { ...primordial, owned: true }]);
	assert.equal(original.current_tier, "seed");
	assert.equal(original.owned, false);
});

test("fallback tier cards separate the badge category and tier without a plugin footer", () => {
	for (const [name, tier] of [["Account Age", "Seed"], ["Streaming", "Newcomer"], ["Game Time", "Casual"], ["Game Variety", "Sampler"]]) {
		const entry = { ...custom(`${name}-${tier}`), name: `${name}: ${tier}` };
		const [card] = buildBadgeCatalog(profile([entry]));
		assert.equal(card.name, name);
		assert.equal(card.info_label, entry.description);
		assert.equal(card.tiers.length, 1);
		assert.equal(card.tiers[0].name, tier);
		assert.equal(card.current_tier, card.tiers[0].key);
		assert.equal(card.complex_icon_static_url, entry.image);
	}
});

test("an unavailable selected tier cannot inherit artwork from a different unlocked tier", () => {
	const entry = { ...custom("primordial"), name: "Account Age: Primordial" };
	const original = { badge_id: 18, name: "Account Age", tiers: [{ key: "seed", name: "Seed", simple_icon_url: "https://example.com/seed.svg", complex_icon_static_url: "https://example.com/seed-detail.svg" }], current_tier: "seed", complex_icon_static_url: "https://example.com/seed-detail.svg" };
	const [card] = buildBadgeCatalog(profile([entry]), [original]);
	assert.equal(card.complex_icon_static_url, entry.image);
	assert.equal(card.current_tier, card.tiers[1].key);
	assert.equal(card.tiers[1].name, "Primordial");
	assert.equal(original.tiers.length, 1);
});

test("classic cards inherit native artwork and custom cards keep their image", () => {
	const staff = native("staff");
	staff.name = "Discord Staff";
	const original = { badge_id: 22, name: "Discord Staff", info_label: "Discord", complex_icon_static_url: "https://example.com/staff-detail.svg", tiers: [] };
	const [card] = buildBadgeCatalog(profile([staff]), [original]);
	assert.equal(card.complex_icon_static_url, original.complex_icon_static_url);
	assert.equal(card.info_label, "Discord");
	const [own] = buildBadgeCatalog(profile([custom("mybadge")]), [original]);
	assert.equal(own.name, "mybadge");
	assert.equal(own.info_label, "");
	assert.equal(own.complex_icon_static_url, "https://example.com/mybadge.svg");
});

test("a different selected activity tier drops stale native stats and progress", () => {
	const entry = { ...custom("universalist"), name: "Game Variety: Universalist", description: "Play 100 detectable PC games with Discord open" };
	const original = { badge_id: 21, name: "Game Variety", info_label: "2 games played", stats: [{ current: 2 }], progress: [{ current: 2, threshold: 5 }], current_tier: 1, tiers: [{ key: 1, name: "Sampler" }, { key: 10, name: "Universalist", simple_icon_url: entry.image }] };
	const [card] = buildBadgeCatalog(profile([entry]), [original]);
	assert.equal(card.info_label, "100 games played");
	assert.equal(card.description, entry.description);
	assert.equal("stats" in card, false);
	assert.equal("progress" in card, false);
	assert.equal(card.current_tier, 10);
	assert.deepEqual(original.stats, [{ current: 2 }]);
});

test("the current numeric tier retains native state and badge-level complex artwork", () => {
	const entry = { ...custom("casual"), name: "Game Time: Casual", description: "Play 1 hour of detectable PC games with Discord open" };
	const original = { badge_id: 20, name: "Game Time", info_label: "1.5 hours played", stats: [{ current: 1.5 }], progress: [{ current: 1.5 }], current_tier: 1, tiers: [{ key: 1, name: "Casual", simple_icon_url: entry.image }, { key: 2, name: "Recreational" }], complex_icon_static_url: "https://example.com/current-detail.svg", complex_icon_animated_url: "https://example.com/current-detail.webp" };
	const [card] = buildBadgeCatalog(profile([entry]), [original]);
	assert.equal(card.info_label, "1.5 hours played");
	assert.deepEqual(card.stats, original.stats);
	assert.deepEqual(card.progress, original.progress);
	assert.equal(card.complex_icon_static_url, original.complex_icon_static_url);
	assert.equal(card.complex_icon_animated_url, original.complex_icon_animated_url);
	assert.equal(card.current_tier, 1);
	assert.equal(card.next_tier, 2);
});

test("localized tiers match image filenames despite CDN query strings and fragments", () => {
	const entry = { ...custom("seed"), name: "Account Age: Seed", image: "https://cdn.discordapp.com/assets/seed.svg?size=80" };
	const original = { badge_id: 18, name: "Account Age", info_label: "Member since 2025", stats: [{ years: 1 }], current_tier: 1, simple_icon_url: "https://media.discordapp.net/assets/seed.svg#preview", tiers: [{ key: 1, name: "Graine", simple_icon_url: "https://media.discordapp.net/assets/seed.svg?size=128#tier" }], complex_icon_static_url: "https://example.com/seed-detail.svg" };
	const [card] = buildBadgeCatalog(profile([entry]), [original]);
	assert.equal(card.current_tier, 1);
	assert.equal(card.tiers.length, 1);
	assert.equal(card.info_label, original.info_label);
	assert.equal(card.complex_icon_static_url, original.complex_icon_static_url);
	assert.deepEqual(card.stats, original.stats);
});

const statEntry = (category, value, patch = {}) => ({
	...custom("stat"), name: `${category}: Selected Tier`, statValue: value, ...patch,
});

test("numeric badge stats format games, hours and years with singulars and zero", () => {
	for (const [category, value, expected] of [
		["Game Variety", 0, "0 games played"], ["Game Variety", -0, "0 games played"],
		["Game Variety", 1.9, "1 game played"], ["Game Variety", 1234.9, "1,234 games played"],
		["Game Time", 1, "1 hour of games played"], ["Game Time", 233.125, "233.125 hours of games played"],
		["Streaming", 1, "1 hour streamed"], ["Streaming", 1000.5, "1,000.5 hours streamed"],
		["Account Age", 1, "1 year"], ["Account Age", 10.5, "10.5 years"],
	]) {
		const entry = statEntry(category, value);
		const data = profile([entry]);
		assert.equal(formatBadgeStat(data.badges[0]), expected);
		assert.equal(buildBadgeCatalog(data)[0].info_label, expected);
		assert.equal(getInjectedBadges(data)[0].description, expected);
	}
	assert.equal(getBadgeStatConfig(statEntry("Game Variety", 1)).label, "Games played");
	assert.equal(getBadgeStatConfig(native("staff")), undefined);
});

test("invalid imported stats are discarded while valid values survive JSON round trips", () => {
	for (const value of [null, "250", -1, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1, {}, []]) {
		const entry = statEntry("Game Variety", value);
		assert.equal(normalizeBadgeStatValue(entry, value), undefined);
		assert.equal(profile([entry]).badges[0].statValue, undefined);
	}
	const entry = statEntry("Game Time", 12.3456789, { tooltipText: "My play time" });
	const preset = { name: "My badge", profile: profile([entry]), savedAt: 1 };
	const restored = normalizeProfileData(JSON.parse(JSON.stringify(preset)).profile).badges[0];
	assert.equal(restored.statValue, entry.statValue);
	assert.equal(restored.tooltipText, entry.tooltipText);
	assert.equal(Object.is(profile([statEntry("Game Variety", -0)]).badges[0].statValue, -0), false);
});

test("numeric overrides update catalog stats and matching progress without changing the tier", () => {
	const entry = statEntry("Game Variety", 250.9);
	const original = { badge_id: 21, name: "Game Variety", info_label: "2 games played", current_tier: 10,
		tiers: [{ key: 10, name: "Selected Tier", simple_icon_url: entry.image, complex_icon_static_url: "https://example.com/large.webp" }],
		stats: [{ unit: "games", value: 2, label: "Played" }, { unit: "burnt_orbs", value: 100 }],
		progress: [{ unit: "games", current: 2, threshold: 500 }, { unit: "hours", current: 17, threshold: 20 }],
	};
	const [card] = buildBadgeCatalog(profile([entry]), [original]);
	assert.equal(card.info_label, "250 games played");
	assert.deepEqual(card.stats, [{ unit: "games", value: 250, label: "Played" }, { unit: "burnt_orbs", value: 100 }]);
	assert.deepEqual(card.progress, [{ unit: "games", current: 250, threshold: 500 }, { unit: "hours", current: 17, threshold: 20 }]);
	assert.equal(card.current_tier, 10);
	assert.equal(card.complex_icon_static_url, original.tiers[0].complex_icon_static_url);
	assert.equal(original.stats[0].value, 2);
	assert.equal(original.progress[0].current, 2);
});

test("custom counts on a different tier do not retain the old progress threshold", () => {
	const entry = statEntry("Game Variety", 250);
	const original = { badge_id: 21, name: "Game Variety", current_tier: 1,
		tiers: [{ key: 1, name: "Sampler" }, { key: 10, name: "Selected Tier", simple_icon_url: entry.image }],
		stats: [{ unit: "games", value: 2 }], progress: [{ unit: "games", current: 2, threshold: 5 }],
	};
	const [card] = buildBadgeCatalog(profile([entry]), [original]);
	assert.equal(card.current_tier, 10);
	assert.deepEqual(card.stats, [{ unit: "games", value: 250 }]);
	assert.equal(card.progress, undefined);
});

test("custom tooltip text takes precedence while numeric stats remain available", () => {
	const entry = statEntry("Streaming", 12.5, { tooltipText: "Streaming with friends" });
	const [card] = buildBadgeCatalog(profile([entry]));
	assert.equal(card.info_label, entry.tooltipText);
	assert.equal(getInjectedBadges(profile([entry]))[0].description, entry.tooltipText);
	assert.deepEqual(card.stats, [{ unit: "hours", value: 12.5 }]);
	const automatic = profile([{ ...entry, statValue: undefined, tooltipText: undefined }]);
	const nativeCard = { badge_id: 19, name: "Streaming", info_label: "17 hours streamed", simple_icon_url: entry.image, tiers: [] };
	assert.equal(buildBadgeCatalog(automatic, [nativeCard])[0].info_label, nativeCard.info_label);
});

test("account age supports whole years and additional months with separate native units", () => {
	const entry = statEntry("Account Age", 10.8, { statMonths: 7 });
	const original = { badge_id: 18, name: "Account Age", current_tier: "age",
		tiers: [{ key: "age", name: "Selected Tier", simple_icon_url: entry.image }],
		stats: [{ unit: "years", value: 2 }, { unit: "months", value: 3 }, { unit: "days", value: 5 }],
		progress: [{ unit: "years", current: 2, threshold: 20 }, { unit: "months", current: 3, threshold: 12 }, { unit: "days", current: 5 }],
	};
	const data = profile([entry]);
	const [card] = buildBadgeCatalog(data, [original]);
	assert.equal(data.badges[0].statValue, 10);
	assert.equal(card.info_label, "10 years, 7 months");
	assert.deepEqual(card.stats, [{ unit: "years", value: 10 }, { unit: "months", value: 7 }, { unit: "days", value: 5 }]);
	assert.deepEqual(card.progress, [{ unit: "years", current: 10, threshold: 20 }, { unit: "months", current: 7, threshold: 12 }, { unit: "days", current: 5 }]);
	assert.equal(formatBadgeStat(statEntry("Account Age", undefined, { statMonths: 1 })), "0 years, 1 month");
	assert.equal(formatBadgeStat(statEntry("Account Age", 1, { statMonths: 0 })), "1 year, 0 months");
	for (const invalid of [-1, 12, 1.5, "7", Infinity]) assert.equal(normalizeBadgeStatMonths(invalid), undefined);
	assert.equal(profile([statEntry("Streaming", 1, { statMonths: 7 })]).badges[0].statMonths, undefined);
});

test("unlock date and rarity overrides preserve native defaults when cleared", () => {
	const unlockedAt = Date.UTC(2026, 0, 20, 12);
	const entry = statEntry("Game Time", 233, { unlockedAt, rarity: 5 });
	const original = { badge_id: 20, name: "Game Time", rarity: 1, current_tier: 3,
		obtained_at: "2020-01-01T00:00:00.000Z", tier_obtained_at: { 1: "2020-01-01T00:00:00.000Z", 3: "2022-01-01T00:00:00.000Z" },
		tiers: [{ key: 3, name: "Selected Tier", simple_icon_url: entry.image, rarity: 3 }],
	};
	const [card] = buildBadgeCatalog(profile([entry]), [original]);
	assert.equal(card.rarity, 5);
	assert.equal(card.tiers.find(tier => tier.key === card.current_tier).rarity, 5);
	assert.equal(original.tiers[0].rarity, 3);
	assert.equal(card.obtained_at, new Date(unlockedAt).toISOString());
	assert.equal(card.tier_obtained_at[3], card.obtained_at);
	assert.equal(card.tier_obtained_at[1], original.tier_obtained_at[1]);
	assert.equal(original.tier_obtained_at[3], "2022-01-01T00:00:00.000Z");
	const [automatic] = buildBadgeCatalog(profile([{ ...entry, unlockedAt: undefined, rarity: undefined }]), [original]);
	assert.equal(automatic.rarity, 3);
	assert.equal(automatic.tiers[0].rarity, 3);
	assert.equal(automatic.obtained_at, original.obtained_at);
	assert.deepEqual(automatic.tier_obtained_at, original.tier_obtained_at);
	for (const invalid of ["2026-01-20", Infinity, 9e15]) assert.equal(profile([{ ...entry, unlockedAt: invalid }]).badges[0].unlockedAt, undefined);
	for (const invalid of [0, 4, 6, "3", null]) assert.equal(profile([{ ...entry, rarity: invalid }]).badges[0].rarity, undefined);
});

test("account age preset years match the Sapling and Bud tiers", () => {
	const presets = PRESETS.flatMap(category => category.badges);
	const sapling = presets.find(preset => preset.name === "Account Age: Sapling");
	const bud = presets.find(preset => preset.name === "Account Age: Bud");
	assert.match(sapling.description, /3 years/);
	assert.match(sapling.image, /217dab/);
	assert.match(bud.description, /4 years/);
	assert.match(bud.image, /26b894/);
	const old = profile([{ ...sapling, id: "sapling", image: bud.image, description: "Having a Discord account for 4 years" },
		{ ...bud, id: "bud", image: sapling.image, description: "My account age" }]);
	assert.equal(old.badges[0].description, sapling.description);
	assert.equal(old.badges[0].image, sapling.image);
	assert.equal(old.badges[1].image, bud.image);
	assert.equal(old.badges[1].description, "My account age");
	assert.equal(getInjectedBadges(old).length, 2);
});

test("selected badge tiers retain category guidance and do not reuse another tier's unlock date", () => {
	const preset = PRESETS.flatMap(category => category.badges).find(value => value.name === "Game Time: Serious");
	const entry = { ...preset, id: "serious", position: "END", link: "" };
	const original = { badge_id: 20, name: "Game Time", current_tier: 1,
		description: "Play more hours of detectable PC games with Discord open to level up this badge.",
		obtained_at: "2025-01-01T00:00:00.000Z",
		tiers: [{ key: 1, name: "Casual", owned: true },
			{ key: 5, name: "Serious", simple_icon_url: entry.image, owned: false },
			{ key: 6, name: "Devoted", owned: false }],
	};
	const snapshot = structuredClone(original);
	const [card] = buildBadgeCatalog(profile([entry]), [original]);
	assert.equal(card.description, original.description);
	assert.equal(card.obtained_at, undefined);
	assert.equal(card.next_tier, 6);
	assert.deepEqual(card.tiers.map(value => value.owned), [true, true, false]);
	assert.deepEqual(original, snapshot);
});
