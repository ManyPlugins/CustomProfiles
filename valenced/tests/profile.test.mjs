import assert from "node:assert/strict";
import test from "node:test";
import {
	DEFAULT_PROFILE,
	buildBadgeCatalog,
	customBadgeId,
	getInjectedBadges,
	mergeBadges,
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
	assert.deepEqual(card.tiers, [seed, primordial]);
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
