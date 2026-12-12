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
    customBadgeId, resolveNativeBadgeId, commitProfile, loadProfileData, PRESETS, DEFAULT_PROFILE,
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

test("native badge details retain their category help text and progress toward the selected tier's successor", () => {
    const api = loadPlugin();
    const presets = api.PRESETS.find(category => category.category === "Game Time").badges;
    const preset = presets.find(value => value.name === "Game Time: Serious");
    const entry = api.presetToEntry(preset);
    const native = {
        badge_id: 20, name: "Game Time", current_tier: 5, next_tier: 6,
        description: "Play more hours of detectable PC games with Discord open to level up this badge.",
        info_label: "233 hours of games played",
        stats: [{ unit: "hours", value: 233 }],
        progress: [{ unit: "hours", current: 233, threshold: 300 }],
        requirements: [{ description: "Keep Discord open", requirement_metadata: true }],
        tiers: [
            { key: 1, name: "Casual", milestone_text: "1 hour", native_metadata: true },
            { key: 5, name: "Serious", simple_icon_url: preset.image, milestone_text: "150 hours" },
            { key: 6, name: "Devoted", milestone_text: "300 hours" },
            { key: 10, name: "Eternal", milestone_text: "5,000 hours" }
        ]
    };
    const snapshot = plain(native);
    api.setProfile("self", profileWith(api, [entry]));
    const [card] = api.mergeDirectoryBadges("self", [native]);
    assert.equal(card.description, native.description);
    assert.equal(card.info_label, native.info_label);
    assert.equal(card.current_tier, 5);
    assert.equal(card.next_tier, 6);
    assert.deepEqual(plain(card.stats), native.stats);
    assert.deepEqual(plain(card.progress), native.progress);
    assert.deepEqual(plain(card.requirements), native.requirements);
    assert.equal(card.tiers[0].milestone_text, native.tiers[0].milestone_text);
    assert.equal(card.tiers[0].native_metadata, true);
    api.setProfile("self", profileWith(api, [{ ...entry, description: "My custom game milestone" }]));
    assert.equal(api.mergeDirectoryBadges("self", [native])[0].description, "My custom game milestone");
    for (const [name, current, next] of [["Casual", 1, 5], ["Eternal", 10, null]]) {
        const selected = api.presetToEntry(presets.find(value => value.name === `Game Time: ${name}`));
        api.setProfile("self", profileWith(api, [selected]));
        const [changed] = api.mergeDirectoryBadges("self", [native]);
        assert.equal(changed.description, native.description);
        assert.equal(changed.current_tier, current);
        assert.equal(changed.next_tier, next);
        assert.equal(changed.stats, undefined);
        assert.equal(changed.progress, undefined);
    }
    assert.deepEqual(native, snapshot);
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
    assert.equal(badge.tiers[0].complex_icon_static_url, entry.largeImage);
    assert.equal(badge.tiers[0].complex_icon_animated_url, entry.animatedImage);
    const native = { badge_id: 21, name: "Game Variety", current_tier: 10, tiers: [
        { key: 1, name: "Sampler", complex_icon_static_url: "https://example.com/sampler.webp" },
        { key: 10, name: "Universalist", simple_icon_url: preset.image, complex_icon_static_url: "https://example.com/native.webp", complex_icon_animated_url: "https://example.com/native.gif" }
    ] };
    const [overridden] = api.mergeDirectoryBadges("self", [native]);
    assert.equal(overridden.tiers[1].complex_icon_static_url, entry.largeImage);
    assert.equal(overridden.tiers[1].complex_icon_animated_url, entry.animatedImage);
    assert.equal(overridden.tiers[0].complex_icon_static_url, native.tiers[0].complex_icon_static_url);
    api.setProfile("self", profileWith(api, [{ ...entry, animatedImage: undefined }]));
    const [staticOnly] = api.mergeDirectoryBadges("self", [native]);
    assert.equal(staticOnly.tiers[1].complex_icon_static_url, entry.largeImage);
    assert.equal(staticOnly.tiers[1].complex_icon_animated_url, undefined);
    assert.equal(native.tiers[1].complex_icon_animated_url, "https://example.com/native.gif");
});

test("editable badge counts render their units and precision across profile and catalog", () => {
    const api = loadPlugin();
    const cases = [
        ["Account Age", "years", 0, 0, "0 years"],
        ["Account Age", "years", 1, 1, "1 year"],
        ["Account Age", "years", 2.5, 2.5, "2.5 years"],
        ["Account Age", "years", 1000, 1000, "1,000 years"],
        ["Streaming", "hours", 0, 0, "0 hours streamed"],
        ["Streaming", "hours", 1, 1, "1 hour streamed"],
        ["Streaming", "hours", 2.75, 2.75, "2.75 hours streamed"],
        ["Streaming", "hours", 1000, 1000, "1,000 hours streamed"],
        ["Game Time", "hours", 0, 0, "0 hours of games played"],
        ["Game Time", "hours", 1, 1, "1 hour of games played"],
        ["Game Time", "hours", 1.2345, 1.2345, "1.2345 hours of games played"],
        ["Game Time", "hours", 1000, 1000, "1,000 hours of games played"],
        ["Game Variety", "games", -0, 0, "0 games played"],
        ["Game Variety", "games", 1, 1, "1 game played"],
        ["Game Variety", "games", 12.99, 12, "12 games played"],
        ["Game Variety", "games", 1000, 1000, "1,000 games played"]
    ];
    for (const [category, unit, input, expectedValue, label] of cases) {
        const preset = api.PRESETS.find(preset => preset.category === category).badges.at(-1);
        const entry = { ...api.presetToEntry(preset), statValue: input };
        api.setProfile("self", profileWith(api, [entry]));
        const [profileBadge] = api.mergeProfileBadges("self", []);
        const [catalogBadge] = api.mergeDirectoryBadges("self", []);
        assert.equal(api.getProfile().badges[0].statValue, expectedValue, `${category}: normalized value`);
        assert.equal(profileBadge.description, label, `${category}: profile fallback`);
        assert.equal(catalogBadge.info_label, label, `${category}: tooltip`);
        assert.deepEqual(plain(catalogBadge.stats), [{ unit, value: expectedValue }], `${category}: catalog count`);
        assert.equal(catalogBadge.tiers[0].name, preset.name.split(": ")[1]);
        assert.equal(catalogBadge.simple_icon_url, preset.image);
    }
});

test("numeric overrides update matching native stats without changing artwork or progress thresholds", () => {
    const api = loadPlugin();
    const preset = api.PRESETS.find(category => category.category === "Game Variety").badges.at(-1);
    const entry = { ...api.presetToEntry(preset), statValue: 1250.9 };
    const native = {
        badge_id: 21, name: "Game Variety", current_tier: 10, info_label: "250 games played",
        tiers: [{ key: 1, name: "Sampler" }, { key: 10, name: "Universalist", simple_icon_url: preset.image,
            complex_icon_static_url: "https://example.com/universalist.webp" }],
        stats: [{ unit: "games", value: 250, native_stat: true }, { unit: "hours", value: 18 }],
        progress: [{ unit: "games", current: 250, threshold: 300, native_progress: true }, { unit: "hours", current: 4, threshold: 7 }]
    };
    const snapshot = plain(native);
    api.setProfile("self", profileWith(api, [entry]));
    const [badge] = api.mergeDirectoryBadges("self", [native]);
    assert.equal(badge.info_label, "1,250 games played");
    assert.deepEqual(plain(badge.stats), [{ unit: "games", value: 1250, native_stat: true }, { unit: "hours", value: 18 }]);
    assert.deepEqual(plain(badge.progress), [{ unit: "games", current: 1250, threshold: 300, native_progress: true }, { unit: "hours", current: 4, threshold: 7 }]);
    assert.equal(badge.current_tier, 10);
    assert.equal(badge.complex_icon_static_url, native.tiers[1].complex_icon_static_url);
    assert.equal(badge.description, preset.description);
    assert.deepEqual(native, snapshot);
    const [repeated] = api.mergeDirectoryBadges("self", [badge]);
    assert.equal(repeated.info_label, badge.info_label);
    assert.deepEqual(plain(repeated.stats), plain(badge.stats));
    assert.deepEqual(plain(repeated.progress), plain(badge.progress));
});

test("a missing stat unit is added without inventing or converting other progress", () => {
    const api = loadPlugin();
    const preset = api.PRESETS.find(category => category.category === "Game Time").badges.at(-1);
    const entry = { ...api.presetToEntry(preset), statValue: 1.5 };
    const native = {
        badge_id: 20, name: "Game Time", current_tier: "eternal",
        tiers: [{ key: "eternal", name: "Eternal", simple_icon_url: preset.image }],
        stats: [{ unit: "games", value: 7 }],
        progress: [{ unit: "days", current: 1, threshold: 3 }]
    };
    api.setProfile("self", profileWith(api, [entry]));
    const [badge] = api.mergeDirectoryBadges("self", [native]);
    assert.deepEqual(plain(badge.stats), [{ unit: "games", value: 7 }, { unit: "hours", value: 1.5 }]);
    assert.deepEqual(plain(badge.progress), native.progress);
    const [noProgress] = api.mergeDirectoryBadges("self", [{ ...native, progress: undefined }]);
    assert.equal(noProgress.progress, undefined);
});

test("custom footer and numeric count can each be cleared back to native badge details", () => {
    const api = loadPlugin();
    const preset = api.PRESETS.find(category => category.category === "Streaming").badges.at(-1);
    const entry = { ...api.presetToEntry(preset), statValue: 12.5, tooltipText: "My streaming milestone" };
    const native = {
        badge_id: 19, name: "Streaming", current_tier: "phenomenon", info_label: "42 hours streamed",
        tiers: [{ key: "phenomenon", name: "Phenomenon", simple_icon_url: preset.image }],
        stats: [{ unit: "hours", value: 42 }]
    };
    api.setProfile("self", profileWith(api, [entry]));
    const [custom] = api.mergeDirectoryBadges("self", [native]);
    assert.equal(custom.info_label, entry.tooltipText);
    assert.equal(api.mergeProfileBadges("self", [])[0].description, entry.tooltipText);
    assert.deepEqual(plain(custom.stats), [{ unit: "hours", value: 12.5 }]);
    api.setProfile("self", profileWith(api, [{ ...entry, tooltipText: undefined }]));
    assert.equal(api.mergeDirectoryBadges("self", [native])[0].info_label, "12.5 hours streamed");
    api.setProfile("self", profileWith(api, [{ ...entry, tooltipText: undefined, statValue: undefined }]));
    const [automatic] = api.mergeDirectoryBadges("self", [native]);
    assert.equal(automatic.info_label, native.info_label);
    assert.deepEqual(plain(automatic.stats), native.stats);
});

test("invalid imported counts leave automatic tooltip and stat data intact", () => {
    const api = loadPlugin();
    const preset = api.PRESETS.find(category => category.category === "Game Variety").badges.at(-1);
    const entry = api.presetToEntry(preset);
    const native = {
        badge_id: 21, name: "Game Variety", current_tier: "universalist", info_label: "250 games played",
        tiers: [{ key: "universalist", name: "Universalist", simple_icon_url: preset.image }],
        stats: [{ unit: "games", value: 250 }]
    };
    for (const invalid of [-1, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1, "250", null, {}, []]) {
        api.setProfile("self", profileWith(api, [{ ...entry, statValue: invalid }]));
        assert.equal(api.getProfile().badges[0].statValue, undefined);
        const [badge] = api.mergeDirectoryBadges("self", [native]);
        assert.equal(badge.info_label, native.info_label);
        assert.deepEqual(plain(badge.stats), native.stats);
    }
});

test("edited counts survive local persistence and JSON transfer without crossing accounts", async () => {
    const api = loadPlugin();
    const edits = [["Account Age", 2.5], ["Streaming", 0], ["Game Time", 1234.75], ["Game Variety", 250]];
    const entries = edits.map(([category, statValue]) => ({
        ...api.presetToEntry(api.PRESETS.find(preset => preset.category === category).badges.at(-1)), statValue
    }));
    await api.commitProfile("self", profileWith(api, entries));
    const exported = JSON.stringify(api.data.get("CustomProfiles_data_self"));
    const reloaded = loadPlugin();
    reloaded.data.set("CustomProfiles_data_self", JSON.parse(exported));
    reloaded.setProfile("self", await reloaded.loadProfileData("self"));
    assert.deepEqual(plain(reloaded.getProfile().badges.map(entry => entry.statValue)), [2.5, 0, 1234.75, 250]);
    assert.deepEqual(plain(reloaded.mergeDirectoryBadges("self", []).map(badge => badge.info_label)),
        ["2.5 years", "0 hours streamed", "1,234.75 hours of games played", "250 games played"]);
    assert.deepEqual(plain(reloaded.mergeProfileBadges("other", [])), []);
    assert.deepEqual(plain(reloaded.mergeDirectoryBadges("other", [])), []);
    await reloaded.commitProfile("other", profileWith(reloaded, entries));
    assert.equal(reloaded.data.has("CustomProfiles_data_other"), false);
});

test("account age months render alongside years without replacing the selected badge tier", () => {
    const api = loadPlugin();
    const preset = api.PRESETS.find(category => category.category === "Account Age").badges.at(-1);
    const cases = [[10, 7, "10 years, 7 months"], [1, 1, "1 year, 1 month"], [0, 0, "0 years, 0 months"]];
    for (const [statValue, statMonths, label] of cases) {
        const entry = { ...api.presetToEntry(preset), statValue, statMonths };
        api.setProfile("self", profileWith(api, [entry]));
        const [card] = api.mergeDirectoryBadges("self", []);
        assert.equal(card.info_label, label);
        assert.equal(api.mergeProfileBadges("self", [])[0].description, label);
        assert.equal(card.tiers.find(tier => tier.key === card.current_tier).name, "Primordial");
        assert.equal(card.simple_icon_url, preset.image);
    }
});

test("unlock date and rarity overrides preserve native tier metadata and clear back to automatic", async () => {
    const api = loadPlugin();
    const preset = api.PRESETS.find(category => category.category === "Game Variety").badges.at(-1);
    const unlockedAt = Date.parse("2026-12-10T12:00:00.000Z");
    const entry = { ...api.presetToEntry(preset), statValue: 250, unlockedAt, rarity: 5 };
    const native = {
        badge_id: 21, name: "Game Variety", current_tier: 10, info_label: "100 games played", rarity: 2,
        obtained_at: "2025-04-03T12:00:00.000Z",
        tier_obtained_at: { 1: "2025-04-03T12:00:00.000Z", 10: "2026-01-02T12:00:00.000Z" },
        tiers: [{ key: 1, name: "Sampler", rarity: 1 }, { key: 10, name: "Universalist", rarity: 3, simple_icon_url: preset.image,
            complex_icon_static_url: "https://example.com/universalist.webp" }]
    };
    const snapshot = plain(native);
    await api.commitProfile("self", profileWith(api, [entry]));
    const [card] = api.mergeDirectoryBadges("self", [native]);
    assert.equal(card.info_label, "250 games played");
    assert.equal(card.rarity, 5);
    assert.equal(card.tiers.find(tier => tier.key === card.current_tier).rarity, 5);
    assert.equal(card.tiers[0].rarity, native.tiers[0].rarity);
    assert.equal(card.obtained_at, "2026-12-10T12:00:00.000Z");
    assert.deepEqual(plain(card.tier_obtained_at), { 1: native.tier_obtained_at[1], 10: "2026-12-10T12:00:00.000Z" });
    assert.equal(card.current_tier, 10);
    assert.equal(card.complex_icon_static_url, native.tiers[1].complex_icon_static_url);
    assert.deepEqual(native, snapshot);
    const imported = api.normalizeProfileData(JSON.parse(JSON.stringify(api.data.get("CustomProfiles_data_self"))));
    assert.equal(imported.badges[0].unlockedAt, unlockedAt);
    assert.equal(imported.badges[0].rarity, 5);
    api.setProfile("self", profileWith(api, [{ ...entry, unlockedAt: undefined, rarity: undefined }]));
    const [automatic] = api.mergeDirectoryBadges("self", [native]);
    assert.equal(automatic.rarity, native.tiers[1].rarity);
    assert.equal(automatic.tiers[1].rarity, native.tiers[1].rarity);
    assert.equal(automatic.tiers[0].rarity, native.tiers[0].rarity);
    assert.equal(automatic.obtained_at, native.obtained_at);
    assert.deepEqual(plain(automatic.tier_obtained_at), native.tier_obtained_at);
    api.setProfile("self", profileWith(api, [{ ...entry, unlockedAt: 0 }]));
    assert.equal(api.mergeDirectoryBadges("self", [native])[0].obtained_at, "1970-01-01T00:00:00.000Z");
});

test("malformed months, unlock dates and rarity values are dropped from imported badge data", () => {
    const api = loadPlugin();
    const preset = api.PRESETS.find(category => category.category === "Account Age").badges.at(-1);
    const entry = { ...api.presetToEntry(preset), statValue: 10 };
    for (const [field, invalidValues] of [
        ["statMonths", [-1, 12, 1.5, NaN, Infinity, "7"]],
        ["unlockedAt", [NaN, Infinity, 1e30, "2026-12-10"]],
        ["rarity", [0, 4, 6, NaN, Infinity, "5"]]
    ]) {
        for (const value of invalidValues) {
            const normalized = profileWith(api, [{ ...entry, [field]: value }]);
            assert.equal(normalized.badges[0][field], undefined, `${field}: invalid value`);
            api.setProfile("self", normalized);
            assert.equal(api.mergeDirectoryBadges("self", [])[0].info_label, "10 years");
        }
    }
    for (const rarity of [1, 2, 3, 5]) {
        api.setProfile("self", profileWith(api, [{ ...entry, rarity }]));
        const [card] = api.mergeDirectoryBadges("self", []);
        assert.equal(card.rarity, rarity);
        assert.equal(card.tiers.find(tier => tier.key === card.current_tier).rarity, rarity);
    }
});

test("comparison lookups resolve remote custom badges to the viewer's native family without changing selection", () => {
    const api = loadPlugin();
    api.setProfile("self", profileWith(api, []));
    for (const [category, family] of [["Account Age", 18], ["Streaming", 19], ["Game Time", 20], ["Game Variety", 21]]) {
        const preset = api.PRESETS.find(value => value.category === category).badges.at(-1);
        const entry = api.presetToEntry(preset);
        api.setRemoteProfile("other", profileWith(api, [entry]));
        const [card] = api.mergeDirectoryBadges("other", []);
        const snapshot = plain(card);
        assert.equal(api.plugin.getComparisonBadgeId(card, "self"), family);
        assert.equal(api.plugin.getComparisonBadgeId(card, "other"), card.badge_id);
        assert.equal(api.plugin.getComparisonBadgeId(card), card.badge_id);
        assert.deepEqual(plain(card), snapshot);
    }
    const localId = "customprofiles_other_unknown";
    for (const card of [
        { badge_id: 21, native_badge_id: 20, custom_profiles_user_id: "other" },
        { badge_id: localId, native_badge_id: 21 },
        ...[undefined, 0, 24, 21.5, "21"].map(native_badge_id => ({ badge_id: localId, native_badge_id, custom_profiles_user_id: "other" }))
    ]) assert.equal(api.plugin.getComparisonBadgeId(card, "self"), card.badge_id);
});

test("comparison cards use account age details and short game or hour counts from the edited stats", () => {
    const api = loadPlugin();
    api.setProfile("self", profileWith(api, []));
    for (const [category, statValue, statMonths, expected] of [
        ["Account Age", 10, 7, "10 years, 7 months"],
        ["Account Age", 1, 1, "1 year, 1 month"],
        ["Game Time", 233, undefined, "233 hours"],
        ["Game Time", 1, undefined, "1 hour"],
        ["Streaming", 1250.75, undefined, "1,250.75 hours"],
        ["Streaming", 0, undefined, "0 hours"],
        ["Game Variety", 250.9, undefined, "250 games"],
        ["Game Variety", 1, undefined, "1 game"],
        ["Game Variety", 0, undefined, "0 games"]
    ]) {
        const preset = api.PRESETS.find(value => value.category === category).badges.at(-1);
        const entry = { ...api.presetToEntry(preset), statValue, statMonths };
        api.setRemoteProfile("other", profileWith(api, [entry]));
        const [card] = api.mergeDirectoryBadges("other", []);
        assert.equal(api.plugin.getComparisonLabel(card), expected, `${category}: ${statValue}`);
    }
    const localId = "customprofiles_other_custom";
    for (const card of [
        { badge_id: 21, native_badge_id: 21, stats: [{ unit: "games", value: 250 }], info_label: "Real game stat" },
        { badge_id: localId, native_badge_id: 1, info_label: "Subscriber since 2020" },
        { badge_id: localId, native_badge_id: 21, info_label: "Custom description" },
        { badge_id: localId, native_badge_id: 20, stats: [{ unit: "games", value: 250 }] },
        ...[-1, Infinity, NaN, "233"].map(value => ({ badge_id: localId, native_badge_id: 20, stats: [{ unit: "hours", value }] }))
    ]) assert.equal(api.plugin.getComparisonLabel(card), undefined);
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

test("legacy Sapling and Bud badges migrate by tier name and keep both selected tiers", () => {
    const api = loadPlugin();
    const presets = api.PRESETS.find(category => category.category === "Account Age").badges;
    const sapling = presets.find(preset => preset.name === "Account Age: Sapling");
    const bud = presets.find(preset => preset.name === "Account Age: Bud");
    assert.ok(presets.indexOf(sapling) < presets.indexOf(bud));
    assert.equal(sapling.image, "https://cdn.discordapp.com/assets/content/217dab12dcb72d4c95f2863e9dddd5c42003345a001684ea55a736172f32eea1.svg");
    assert.equal(bud.image, "https://cdn.discordapp.com/assets/content/26b89419a4f562ab31a1a72eac04833aa1026af937f1d53c088ec258df3db84b.svg");
    const legacy = [
        { ...api.presetToEntry(sapling), id: "old-sapling", image: bud.image, description: "Having a Discord account for 4 years" },
        { ...api.presetToEntry(bud), id: "old-bud", image: sapling.image, description: "Having a Discord account for 3 years" }
    ];
    const snapshot = plain(legacy);
    const normalized = profileWith(api, legacy);
    assert.deepEqual(plain(normalized.badges.map(entry => [entry.id, entry.name, entry.image, entry.description])), [
        ["old-sapling", sapling.name, sapling.image, "Having a Discord account for 3 years"],
        ["old-bud", bud.name, bud.image, "Having a Discord account for 4 years"]
    ]);
    assert.equal(api.getDisplayEntries(normalized.badges).length, 2);
    api.setProfile("self", normalized);
    assert.deepEqual(plain(api.mergeProfileBadges("self", []).map(badge => badge.iconSrc)), [sapling.image, bud.image]);
    const directory = api.mergeDirectoryBadges("self", []);
    assert.deepEqual(plain(directory.map(badge => badge.tiers.find(tier => tier.key === badge.current_tier).name)), ["Sapling", "Bud"]);
    const custom = profileWith(api, legacy.map(entry => ({ ...entry, description: `My ${entry.name} description` })));
    assert.deepEqual(plain(custom.badges.map(entry => [entry.image, entry.description])), [
        [sapling.image, `My ${sapling.name} description`],
        [bud.image, `My ${bud.name} description`]
    ]);
    assert.deepEqual(plain(legacy), snapshot);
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
