const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

let ts;
try {
    ts = require(process.env.CUSTOMPROFILES_TYPESCRIPT || "typescript");
} catch (error) {
    const scratchTypescript = path.resolve(__dirname, "../../tools/node_modules/typescript");
    if (!fs.existsSync(scratchTypescript)) throw error;
    ts = require(scratchTypescript);
}

const source = fs.readFileSync(path.resolve(__dirname, "../index.tsx"), "utf8");
const testExports = `
module.exports.__test = {
    normalizeProfileData, presetToEntry, getDisplayEntries, mergeProfileBadges,
    mergeDirectoryBadges, getDirectoryBadge, saveBadgeOrder, saveBadgeVisibility,
    customBadgeId, resolveNativeBadgeId, PRESETS, DEFAULT_PROFILE,
    setProfile(userId, data) {
        profileOwnerId = userId;
        cachedProfile = normalizeProfileData(data);
        invalidateProfileCaches();
    },
    getProfile() { return cachedProfile; },
    waitForSave() { return pendingProfileSave; },
    setRemoteProfile(userId, data) { remoteProfiles.set(userId, normalizeProfileData(data)); },
    setSettings(values) { Object.assign(settings.store, values); }
};
`;
const compiled = ts.transpileModule(source + testExports, {
    fileName: "index.tsx",
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React }
}).outputText;

function loadPlugin() {
    const data = new Map();
    const selfUser = { id: "self" };
    const modules = {
        "@components/BaseText": {},
        "@components/Button": {},
        "@components/Heading": {},
        "@components/Text": {},
        "@api/index": {
            DataStore: {
                get: async key => structuredClone(data.get(key)),
                set: async (key, value) => { data.set(key, structuredClone(value)); }
            }
        },
        "@api/Settings": {
            definePluginSettings: definitions => ({
                store: Object.fromEntries(Object.entries(definitions).map(([key, entry]) => [key, entry.default])),
                use: () => ({})
            })
        },
        "@api/PluginManager": { isPluginEnabled: () => false },
        "@utils/discord": {},
        "@utils/modal": {},
        "@utils/types": {
            __esModule: true,
            default: plugin => plugin,
            OptionType: { BOOLEAN: "boolean", STRING: "string", COMPONENT: "component" }
        },
        "@webpack": { fluxStores: new Map() },
        "@webpack/common": {
            UserStore: { getCurrentUser: () => selfUser, getUser: id => ({ id }) },
            GuildMemberStore: {},
            IconUtils: {},
            UsernameUtils: {},
            DisplayProfileUtils: {},
            SnowflakeUtils: { extractTimestamp: () => 0 },
            OverridePremiumTypeStore: { getState: () => ({ premiumTypeActual: 0 }) },
            React: { createElement: (...args) => ({ args }) }
        }
    };
    const exports = {};
    const context = vm.createContext({
        module: { exports }, exports, console, URL, Date, setTimeout, clearTimeout,
        setInterval, clearInterval, queueMicrotask,
        fetch: () => { throw new Error("Tests must not contact a sync server"); },
        require(name) {
            if (!(name in modules)) throw new Error(`Unexpected plugin import: ${name}`);
            return modules[name];
        }
    });
    new vm.Script(compiled, { filename: "CustomProfiles.test.js" }).runInContext(context);
    const api = context.module.exports.__test;
    api.setSettings({ syncEnabled: false, apiUrl: "", showOriginalProfiles: false });
    return { ...api, data, fluxStores: modules["@webpack"].fluxStores, plugin: context.module.exports.default };
}

function plain(value) {
    return JSON.parse(JSON.stringify(value));
}

function profileWith(api, badges, extra = {}) {
    return api.normalizeProfileData({ ...api.DEFAULT_PROFILE, badges, ...extra });
}

test("every preset renders exactly once in the profile and badge directory", () => {
    const api = loadPlugin();
    const presets = api.PRESETS.flatMap(category => category.badges);
    assert.equal(presets.length, 84);
    for (const preset of presets) {
        const entry = api.presetToEntry(preset);
        api.setProfile("self", profileWith(api, [entry]));
        const profile = api.mergeProfileBadges("self", []);
        const directory = api.mergeDirectoryBadges("self", []);
        assert.equal(profile.length, 1, `${preset.name}: profile count`);
        assert.equal(directory.length, 1, `${preset.name}: directory count`);
        assert.equal(directory[0].simple_icon_url, preset.image, `${preset.name}: directory image`);
        const repeatProfile = api.mergeProfileBadges("self", profile);
        const repeatDirectory = api.mergeDirectoryBadges("self", directory);
        assert.equal(repeatProfile.length, 1, `${preset.name}: repeated profile merge`);
        assert.equal(repeatDirectory.length, 1, `${preset.name}: repeated directory merge`);
    }
});

test("new SVG badges retain their full image URL in profile and directory", () => {
    const api = loadPlugin();
    const presets = api.PRESETS.flatMap(category => category.badges).filter(preset => preset.image.endsWith(".svg"));
    assert.equal(presets.length, 41);
    for (const preset of presets) {
        const entry = api.presetToEntry(preset);
        api.setProfile("self", profileWith(api, [entry]));
        const [badge] = api.mergeProfileBadges("self", []);
        assert.equal(badge.iconSrc, preset.image, preset.name);
        const [directoryBadge] = api.mergeDirectoryBadges("self", []);
        assert.equal(directoryBadge.complex_icon_static_url, preset.image, preset.name);
        assert.equal(directoryBadge.owned, true, preset.name);
        assert.equal(directoryBadge.hidden, false, preset.name);
    }
});

test("evolving tooltips separate the category and tier without a plugin footer", () => {
    const api = loadPlugin();
    for (const category of api.PRESETS.filter(category => ["Account Age", "Streaming", "Game Time", "Game Variety"].includes(category.category))) {
        for (const preset of category.badges) {
            const entry = api.presetToEntry(preset);
            api.setProfile("self", profileWith(api, [entry]));
            const [badge] = api.mergeDirectoryBadges("self", []);
            const tier = badge.tiers.find(tier => tier.key === badge.current_tier);
            assert.equal(badge.name, category.category);
            assert.equal(tier.name, preset.name.split(": ")[1]);
            assert.notEqual(badge.info_label, "CustomProfiles");
        }
    }
});

test("tooltips inherit selected-tier artwork and preserve current real stats", () => {
    const api = loadPlugin();
    const preset = api.PRESETS.find(category => category.category === "Game Variety").badges.at(-1);
    const entry = api.presetToEntry(preset);
    api.setProfile("self", profileWith(api, [entry]));
    const native = {
        badge_id: 21, name: "Game Variety", current_tier: 10, rarity: 3,
        simple_icon_url: preset.image, complex_icon_static_url: "https://example.com/current.webp",
        info_label: "250 games played", stats: [{ unit: "games", value: 250 }],
        tiers: [{ key: 10, name: "Universalist", simple_icon_url: preset.image,
            complex_icon_static_url: "https://example.com/universalist.webp",
            complex_icon_animated_url: "https://example.com/universalist.gif" }]
    };
    const [badge] = api.mergeDirectoryBadges("self", [native]);
    assert.equal(badge.name, "Game Variety");
    assert.equal(badge.current_tier, 10);
    assert.equal(badge.tiers[0].name, "Universalist");
    assert.equal(badge.info_label, "250 games played");
    assert.equal(badge.complex_icon_static_url, native.tiers[0].complex_icon_static_url);
    assert.equal(badge.complex_icon_animated_url, native.tiers[0].complex_icon_animated_url);
    assert.equal(badge.rarity, 3);
    assert.deepEqual(plain(badge.stats), native.stats);
    assert.equal(native.tiers[0].owned, undefined);
    api.fluxStores.set("BadgeDirectoryStore", { getBadges: () => api.mergeDirectoryBadges("self", [native]) });
    assert.equal(api.getDirectoryBadge(api.customBadgeId("self", entry), "self").complex_icon_static_url, native.tiers[0].complex_icon_static_url);
});

test("choosing a different tier never reuses the current tier's artwork or stats", () => {
    const api = loadPlugin();
    const preset = api.PRESETS.find(category => category.category === "Game Variety").badges.at(-1);
    const entry = api.presetToEntry(preset);
    api.setProfile("self", profileWith(api, [entry]));
    const native = { badge_id: 21, name: "Game Variety", current_tier: "sampler", info_label: "2 games played",
        complex_icon_static_url: "https://example.com/wrong-tier.webp",
        complex_icon_animated_url: "https://example.com/wrong-tier.gif",
        stats: [{ unit: "games", value: 2 }],
        tiers: [{ key: "sampler", name: "Sampler" }, { key: "universalist", name: "Universalist", simple_icon_url: preset.image + "?size=64" }]
    };
    const [fallback] = api.mergeDirectoryBadges("self", [native]);
    assert.equal(fallback.current_tier, "universalist");
    assert.equal(fallback.complex_icon_static_url, preset.image);
    assert.equal(fallback.complex_icon_animated_url, undefined);
    assert.equal(fallback.info_label, "100 games played");
    assert.equal(fallback.stats, undefined);
    native.tiers[1].complex_icon_static_url = "https://example.com/right-tier.webp";
    const [selected] = api.mergeDirectoryBadges("self", [native]);
    assert.equal(selected.complex_icon_static_url, native.tiers[1].complex_icon_static_url);
});

test("tooltip overrides survive normalization and take precedence over catalog defaults", () => {
    const api = loadPlugin();
    const preset = api.PRESETS.find(category => category.category === "Game Variety").badges.at(-1);
    const entry = { ...api.presetToEntry(preset), largeImage: "https://example.com/large.webp", animatedImage: "https://example.com/animated.gif", tooltipText: "250 games played" };
    api.setProfile("self", profileWith(api, [entry]));
    const [badge] = api.mergeDirectoryBadges("self", []);
    assert.equal(badge.complex_icon_static_url, entry.largeImage);
    assert.equal(badge.complex_icon_animated_url, entry.animatedImage);
    assert.equal(badge.info_label, entry.tooltipText);
    assert.equal(badge.simple_icon_url, preset.image);
});

test("adding a badge preserves unrelated real badges and leaves inputs untouched", () => {
    const api = loadPlugin();
    const entry = api.presetToEntry(api.PRESETS[0].badges[0]);
    api.setProfile("self", profileWith(api, [entry]));
    const real = [{ id: "real_achievement", description: "Real badge", icon: "real-icon" }];
    const directory = [{ badge_id: "real-directory", name: "Real badge", owned: true }];
    const merged = api.mergeProfileBadges("self", real);
    const mergedDirectory = api.mergeDirectoryBadges("self", directory);
    assert.equal(merged.filter(badge => badge.id === "real_achievement").length, 1);
    assert.equal(mergedDirectory.filter(badge => badge.badge_id === "real-directory").length, 1);
    assert.equal(merged.length, 2);
    assert.equal(mergedDirectory.length, 2);
    assert.equal(real.length, 1);
    assert.equal(directory.length, 1);
});

test("a selected modern tier replaces only its real badge family", () => {
    const api = loadPlugin();
    const preset = api.PRESETS.flatMap(category => category.badges).find(badge => badge.name === "Account Age: Primordial");
    const entry = api.presetToEntry(preset);
    api.setProfile("self", profileWith(api, [entry]));
    const real = [
        { id: "account_age", icon: "old-age-icon", description: "Real account age" },
        { id: "quest_completed", icon: "quest-icon", description: "Completed a Quest" }
    ];
    const directory = [
        { badge_id: 18, name: "Account Age", owned: true },
        { badge_id: 14, name: "Completed a Quest", owned: true }
    ];
    const merged = api.mergeProfileBadges("self", real);
    const mergedDirectory = api.mergeDirectoryBadges("self", directory);
    assert.equal(merged.length, 2);
    assert.equal(merged.some(badge => badge.id === "account_age"), false);
    assert.equal(merged.some(badge => badge.id === "quest_completed"), true);
    assert.equal(mergedDirectory.length, 2);
    assert.equal(mergedDirectory.some(badge => badge.badge_id === 18), false);
    assert.equal(mergedDirectory.some(badge => badge.badge_id === 14), true);
    assert.equal(merged.find(badge => badge.id === api.customBadgeId("self", entry)).iconSrc, preset.image);
});

test("local overrides stay isolated to their account and respect the master switch", () => {
    const api = loadPlugin();
    const entry = api.presetToEntry(api.PRESETS[0].badges[0]);
    const real = [{ id: "real", icon: "real-icon", description: "Real badge" }];
    const realDirectory = [{ badge_id: "real", name: "Real badge" }];
    api.setProfile("self", profileWith(api, [entry]));
    assert.deepEqual(plain(api.mergeProfileBadges("other", real)), real);
    assert.deepEqual(plain(api.mergeDirectoryBadges("other", realDirectory)), realDirectory);
    api.setProfile("self", profileWith(api, [entry], { enabled: false }));
    assert.deepEqual(plain(api.mergeProfileBadges("self", real)), real);
    assert.deepEqual(plain(api.mergeDirectoryBadges("self", realDirectory)), realDirectory);
});

test("badge visibility and order persist locally and stay consistent across views", async () => {
    const api = loadPlugin();
    const [first, second, third] = api.PRESETS[0].badges.slice(0, 3).map(api.presetToEntry);
    api.setProfile("self", profileWith(api, [first, second, third]));
    const firstId = api.customBadgeId("self", first);
    const secondId = api.customBadgeId("self", second);
    const thirdId = api.customBadgeId("self", third);
    assert.equal(api.saveBadgeOrder([thirdId, firstId, secondId]), true);
    assert.equal(api.saveBadgeVisibility({ badgeId: firstId, hidden: true }), true);
    await api.waitForSave();
    assert.deepEqual(plain(api.mergeProfileBadges("self", []).map(badge => badge.id)), [thirdId, secondId]);
    const directory = api.mergeDirectoryBadges("self", []);
    assert.deepEqual(plain(directory.map(badge => badge.badge_id)), [thirdId, firstId, secondId]);
    assert.equal(directory.find(badge => badge.badge_id === firstId).hidden, true);
    assert.equal(api.getDirectoryBadge(firstId, "self").hidden, true);
    const persisted = api.data.get("CustomProfiles_data_self");
    assert.deepEqual(persisted.badgeDisplayOrder, [thirdId, firstId, secondId]);
    assert.deepEqual(persisted.hiddenBadgeIds, [firstId]);
    api.setProfile("self", persisted);
    assert.deepEqual(plain(api.mergeProfileBadges("self", []).map(badge => badge.id)), [thirdId, secondId]);
    assert.equal(api.saveBadgeVisibility({ badgeId: firstId, hidden: false }), true);
    await api.waitForSave();
    assert.deepEqual(plain(api.mergeProfileBadges("self", []).map(badge => badge.id)), [thirdId, firstId, secondId]);
    assert.equal(api.getDirectoryBadge(firstId, "self").hidden, false);
});

test("native badge editing falls through when overrides are absent or disabled", () => {
    const api = loadPlugin();
    api.setProfile("self", profileWith(api, []));
    assert.equal(api.saveBadgeOrder([22, 18]), false);
    assert.equal(api.saveBadgeVisibility({ badgeId: 22, hidden: true }), false);
    const entry = api.presetToEntry(api.PRESETS[0].badges[0]);
    api.setProfile("self", profileWith(api, [entry], { enabled: false }));
    assert.equal(api.saveBadgeOrder([22, 18]), false);
    assert.equal(api.saveBadgeVisibility({ badgeId: 22, hidden: true }), false);
    assert.equal(api.data.size, 0);
});

test("numeric native badge visibility stays local alongside selected badges", async () => {
    const api = loadPlugin();
    const entry = api.presetToEntry(api.PRESETS[0].badges[0]);
    api.setProfile("self", profileWith(api, [entry]));
    const real = [{ id: "quest_completed", icon: "quest-icon", description: "Completed a Quest" }];
    const directory = [{ badge_id: 14, name: "Completed a Quest", owned: true, hidden: false }];
    assert.equal(api.saveBadgeVisibility({ badgeId: 14, hidden: true }), true);
    await api.waitForSave();
    assert.equal(api.mergeProfileBadges("self", real).some(badge => badge.id === "quest_completed"), false);
    assert.equal(api.mergeDirectoryBadges("self", directory).find(badge => badge.badge_id === 14).hidden, true);
    assert.deepEqual(api.data.get("CustomProfiles_data_self").hiddenBadgeIds, ["14"]);
    assert.equal(api.saveBadgeVisibility({ badgeId: 14, hidden: false }), true);
    await api.waitForSave();
    assert.equal(api.mergeProfileBadges("self", real).some(badge => badge.id === "quest_completed"), true);
});

test("an originally hidden native badge can be shown locally and hidden again", async () => {
    const api = loadPlugin();
    const entry = api.presetToEntry(api.PRESETS[0].badges[0]);
    api.setProfile("self", profileWith(api, [entry]));
    const originallyHidden = {
        badge_id: 14,
        name: "Completed a Quest",
        description: "Completed a Quest",
        owned: true,
        hidden: true,
        simple_icon_url: "https://cdn.discordapp.com/badge-icons/quest.svg",
        simple_icon_raster_url: "https://cdn.discordapp.com/badge-icons/quest.png"
    };
    const unowned = { ...originallyHidden, badge_id: 19, name: "Streaming", owned: false };
    const storeCalls = [];
    api.fluxStores.set("BadgeDirectoryStore", {
        getBadges(userId) {
            storeCalls.push(userId);
            return [originallyHidden, unowned];
        },
        emitChange() {}
    });
    assert.equal(api.mergeProfileBadges("self", []).some(badge => badge.id === "quest_completed"), false);
    assert.equal(api.saveBadgeVisibility({ badgeId: 14, hidden: false }), true);
    assert.equal(api.saveBadgeVisibility({ badgeId: 19, hidden: false }), true);
    await api.waitForSave();
    const merged = api.mergeProfileBadges("self", []);
    const restored = merged.find(badge => badge.id === "quest_completed");
    assert.equal(restored.iconSrc, originallyHidden.simple_icon_raster_url);
    assert.equal(restored.description, originallyHidden.description);
    assert.equal(merged.some(badge => badge.id === "streaming"), false);
    assert.equal(api.mergeDirectoryBadges("self", [originallyHidden]).find(badge => badge.badge_id === 14).hidden, false);
    assert.equal(originallyHidden.hidden, true);
    assert.deepEqual(api.data.get("CustomProfiles_data_self").visibleBadgeIds, ["14", "19"]);
    assert.ok(storeCalls.every(userId => userId === "self"));
    assert.equal(api.mergeProfileBadges("self", merged).filter(badge => badge.id === "quest_completed").length, 1);
    assert.equal(api.saveBadgeVisibility({ badgeId: 14, hidden: true }), true);
    await api.waitForSave();
    assert.equal(api.mergeProfileBadges("self", []).some(badge => badge.id === "quest_completed"), false);
    assert.equal(api.mergeDirectoryBadges("self", [originallyHidden]).find(badge => badge.badge_id === 14).hidden, true);
    assert.deepEqual(api.data.get("CustomProfiles_data_self").visibleBadgeIds, ["19"]);
});

test("START badges lead real badges until an explicit customization order is saved", async () => {
    const api = loadPlugin();
    const start = { id: "start", name: "Custom Start", description: "Leading badge", image: "https://example.com/start.png", position: "START", link: "" };
    const end = api.presetToEntry(api.PRESETS[0].badges[0]);
    api.setProfile("self", profileWith(api, [end, start]));
    const startId = api.customBadgeId("self", start);
    const endId = api.customBadgeId("self", end);
    const real = [{ id: "quest_completed", icon: "quest", description: "Completed a Quest" }];
    const directory = [{ badge_id: 14, name: "Completed a Quest", description: "Completed a Quest", owned: true }];
    assert.deepEqual(plain(api.mergeProfileBadges("self", real).map(badge => badge.id)), [startId, "quest_completed", endId]);
    assert.deepEqual(plain(api.mergeDirectoryBadges("self", directory).map(badge => badge.badge_id)), [startId, 14, endId]);
    assert.equal(api.saveBadgeOrder([endId, 14, startId]), true);
    await api.waitForSave();
    assert.deepEqual(plain(api.mergeProfileBadges("self", real).map(badge => badge.id)), [endId, "quest_completed", startId]);
    assert.deepEqual(plain(api.mergeDirectoryBadges("self", directory).map(badge => badge.badge_id)), [endId, 14, startId]);
});

test("each selected badge is deduplicated and only highest Nitro and boost tiers display", () => {
    const api = loadPlugin();
    const entries = api.PRESETS.flatMap(category => category.badges).map(api.presetToEntry);
    const display = api.getDisplayEntries([...entries, ...entries.map(entry => ({ ...entry, id: `${entry.id}-duplicate` }))]);
    const standardCount = entries.filter(entry => entry.badgeType !== "nitro" && entry.badgeType !== "boost").length;
    assert.equal(display.length, standardCount + 2);
    assert.equal(display.filter(entry => entry.badgeType === "nitro").length, 1);
    assert.equal(display.filter(entry => entry.badgeType === "boost").length, 1);
    assert.equal(display.find(entry => entry.badgeType === "nitro").discordBadgeId, "premium_tenure_72_month_v2");
    assert.equal(display.find(entry => entry.badgeType === "boost").discordBadgeId, "guild_booster_lvl9");
    api.setProfile("self", profileWith(api, entries));
    assert.equal(api.mergeProfileBadges("self", []).length, display.length);
    assert.equal(api.mergeDirectoryBadges("self", []).length, display.length);
});

test("directory lookup cannot expose another account's synthetic badge", () => {
    const api = loadPlugin();
    const entry = api.presetToEntry(api.PRESETS[0].badges[0]);
    api.setProfile("self", profileWith(api, [entry]));
    const id = api.customBadgeId("self", entry);
    assert.equal(api.getDirectoryBadge(id, "other"), undefined);
    assert.equal(api.getDirectoryBadge("staff", "self"), undefined);
    assert.equal(api.getDirectoryBadge(id, "self").name, entry.name);
});

test("native detail requests resolve only the selected account's known badge families", () => {
    const api = loadPlugin();
    const preset = api.PRESETS.find(category => category.category === "Game Variety").badges.at(-1);
    const entry = api.presetToEntry(preset);
    const custom = { id: "own", name: "Custom", image: "https://example.com/own.png" };
    api.setProfile("self", profileWith(api, [entry, custom]));
    assert.equal(api.resolveNativeBadgeId(api.customBadgeId("self", entry), "self"), 21);
    assert.equal(api.resolveNativeBadgeId(api.customBadgeId("self", entry), "other"), undefined);
    assert.equal(api.resolveNativeBadgeId(api.customBadgeId("self", custom), "self"), undefined);
    assert.equal(api.resolveNativeBadgeId("game_variety", "self"), undefined);
});

test("synced profiles honor show-original settings without changing local data", () => {
    const api = loadPlugin();
    const entry = api.presetToEntry(api.PRESETS[0].badges[0]);
    api.setProfile("self", profileWith(api, []));
    api.setRemoteProfile("other", profileWith(api, [entry]));
    assert.equal(api.mergeProfileBadges("other", []).length, 1);
    assert.equal(api.mergeDirectoryBadges("other", []).length, 1);
    assert.equal(api.mergeProfileBadges("self", []).length, 0);
    api.setSettings({ showOriginalProfiles: true });
    assert.equal(api.mergeProfileBadges("other", []).length, 0);
    assert.equal(api.mergeDirectoryBadges("other", []).length, 0);
    assert.equal(api.data.size, 0);
});

test("legacy Gifting Icon data migrates without becoming Gifting Legend", () => {
    const api = loadPlugin();
    const icon = api.PRESETS.flatMap(category => category.badges).find(preset => preset.name === "Gifting Icon");
    const legacy = { ...api.presetToEntry(icon), discordBadgeId: "gifting_legend" };
    const normalized = api.normalizeProfileData({ badges: [legacy] });
    assert.equal(normalized.badges[0].discordBadgeId, "gifting_icon");
    assert.equal(normalized.badges[0].image, icon.image);
    assert.equal(normalized.badges[0].name, "Gifting Icon");
});

test("invalid imported badge data is ignored without breaking valid badges", () => {
    const api = loadPlugin();
    const valid = api.presetToEntry(api.PRESETS[0].badges[0]);
    const normalized = api.normalizeProfileData({ badges: [null, 12, {}, valid], badgeDisplayOrder: ["valid", null], hiddenBadgeIds: [1, "hidden"], visibleBadgeIds: [null, "visible"] });
    assert.equal(normalized.badges.length, 1);
    assert.deepEqual(plain(normalized.badgeDisplayOrder), ["valid"]);
    assert.deepEqual(plain(normalized.hiddenBadgeIds), ["hidden"]);
    assert.deepEqual(plain(normalized.visibleBadgeIds), ["visible"]);
});

test("malformed saved badge dates cannot crash the badge directory", () => {
    const api = loadPlugin();
    for (const sinceDate of ["not-a-date", Infinity, 1e30]) {
        const entry = { id: "invalid-date", name: "Custom Badge", description: "Custom badge", image: "https://example.com/badge.png", position: "END", link: "", sinceDate };
        api.setProfile("self", profileWith(api, [entry]));
        const [badge] = api.mergeDirectoryBadges("self", []);
        assert.equal(badge.obtained_at, undefined);
    }
});
