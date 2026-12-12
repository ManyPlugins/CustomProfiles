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

// Read the actual plugin patches, so tests catch regressions in shipped patterns.
const pluginSource = fs.readFileSync(path.resolve(__dirname, "../index.tsx"), "utf8");
const ast = ts.createSourceFile("index.tsx", pluginSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const pluginNode = ast.statements.find(ts.isExportAssignment).expression.arguments[0];
const patchesNode = pluginNode.properties.find(property => property.name?.getText(ast) === "patches");
const patches = vm.runInNewContext(`(${patchesNode.initializer.getText(ast)})`);

function canonicalize(match) {
    return typeof match === "string" ? match : new RegExp(match.source.replace(/\\i/g, "(?:[A-Za-z_$][\\w$]*)"), match.flags);
}
function matchesFind(patch, source) {
    const find = canonicalize(patch.find);
    return typeof find === "string" ? source.includes(find) : find.test(source);
}
function forHelper(helper) {
    const patch = patches.find(patch => [].concat(patch.replacement).some(item => item.replace.includes(`$self.${helper}`)));
    assert.ok(patch, `Missing patch for ${helper}`);
    return patch;
}
function apply(patch, source) {
    assert.equal(matchesFind(patch, source), true, `Find failed: ${patch.find}`);
    let result = source;
    for (const replacement of [].concat(patch.replacement)) {
        const pattern = canonicalize(replacement.match);
        const globalPattern = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : pattern.flags + "g");
        assert.equal([...result.matchAll(globalPattern)].length, 1, `Expected one match: ${replacement.match}`);
        result = result.replace(pattern, replacement.replace.replaceAll("$self", "CustomProfiles"));
        new vm.Script(`(function(){${result}\n})`);
    }
    return result;
}
function run(source, bindings = {}) {
    const context = vm.createContext({ module: { exports: {} }, console, Promise, ...bindings });
    new vm.Script(source).runInContext(context);
    return context.module.exports;
}

// Small representative methods reflect the supported Discord data model. No
// downloaded Discord bundle is required to run these tests.
const directory = String.raw`
class Store {
    static displayName="BadgeDirectoryStore";
    getBadges(e){let t=e??currentUser.id;if(null==t)return[];let n=cache.get(t);return null!=n?Array.from(n.badges.values()):[]}
    hasCatalogFor(e){return cache.get(e)?.catalogFetched??!1}
    getBadgeById(e,t){let n=t??currentUser.id;return null!=n?cache.get(n)?.badges.get(e):void 0}
    getSingleRequirementProgress(){}
}
module.exports=Store;
`.replace(/\n\s*(?=hasCatalogFor|getBadgeById|getSingleRequirementProgress)/g, "");
const resolver = String.raw`
let l={staff:22,premium_tenure_72_month_v2:1};
let i={enum:{ACCOUNT_AGE:18}},d=new Map([[1,"premium"]]);
function forward(e){let t=l[e];if(null!=t)return t;let n=i.enum[e.toUpperCase()];return"number"==typeof n?n:void 0}
function inverse(e){return d.get(e)??nativeInverse(e)}
module.exports={forward,inverse};
`;
const actions = String.raw`
function o(){return {displayOrder:[14],hiddenBadges:new Set}}
function order(e){var t;let n=o(),r=null!=n&&(t=n.displayOrder,e.length===t.length&&e.every((e,n)=>e===t[n]));dispatch({type:"USER_PROFILE_SETTINGS_SET_PENDING_CHANGES",pendingBadgeDisplayOrder:r?void 0:[...e]})}
const actions={hidden:function(e){var t,n;let r,a,{badgeId:s,hidden:l,reorderableBadgeIds:c,hiddenBadgeIds:u,canReorder:_}=e;_&&order(l?c.filter(e=>e!==s):[...c,s]),t=l?[...u,s]:u.filter(e=>e!==s),a=null!=(r=o())&&(n=r.hiddenBadges,t.length===n.size&&t.every(e=>n.has(e))),dispatch({type:"USER_PROFILE_SETTINGS_SET_PENDING_CHANGES",pendingBadgeHiddenBadges:a?void 0:[...t]})}};
module.exports={order,hidden:actions.hidden};
`;
const pending = String.raw`
const handlers={USER_PROFILE_SETTINGS_SET_PENDING_CHANGES:function(e){let{type:t,guildId:n,...i}=e;pendingState[n??"@me"]={...pendingState[n??"@me"],...i}}};
module.exports=handlers.USER_PROFILE_SETTINGS_SET_PENDING_CHANGES;
`;
const requests = String.raw`
const start="BADGE_DIRECTORY_FETCH_START",u={default:{getCurrentUser(){return {id:"self"}}}};
async function single(e,t){let n=t??u.default.getCurrentUser()?.id;request("single",e,n)}
const actions={summary:function(e,t){let n=t??u.default.getCurrentUser()?.id;return Promise.resolve(request("summary",e,n))},ack:async function(e){let t=u.default.getCurrentUser()?.id;request("ack",e,t)}};
module.exports={single,...actions};
`;
const profile = String.raw`
class Store{static displayName="UserProfileStore";getUserProfile(e){return profiles[e]}getGuildMemberProfile(e,t){return members[e]?.[t]}}
module.exports=Store;
`;
const banner = String.raw`
function banner(props){let state=props.state??(props.ready?"LOADED":"SHOULD_LOAD");let p=props.displayProfile,a=props.banner,b=props.animate,c=props.size;let result=p.getPreviewBanner(a,b,c);return result?{state:"COMPLETE",result}:null}
module.exports=banner;
`;
const comparison = String.raw`
const W={$:{PREMIUM_TENURE:1,GUILD_BOOSTER:12}},location="BadgeSocialComparison";
function comparisonLabel(e){if(e.badge_id===W.$.PREMIUM_TENURE||e.badge_id===W.$.GUILD_BOOSTER)return function(e){return "tenure"}(e);return e.info_label}
function viewerBadge(badge,viewer){return subscribe(()=>null!=viewer&&null!=badge?store.getBadgeById(badge.badge_id,viewer):void 0,[badge,viewer])}
module.exports={comparisonLabel,viewerBadge};
`;

test("badge action find cannot be consumed by hooks that only read pending arrays", () => {
    const patch = forHelper("saveBadgeOrder");
    assert.equal(matchesFind(patch, actions), true);
    assert.equal(matchesFind(patch, "function hook(){return store.getPendingChanges().pendingBadgeHiddenBadges}"), false);
    assert.equal(matchesFind(patch, 'const menu={reorderableBadgeIds:e,hiddenBadgeIds:t.map(x=>x.id),canReorder:true}'), false);
});

test("every source patch matches once and generates valid JavaScript", () => {
    const fixtures = [directory, resolver, actions, pending, requests, profile, banner, comparison];
    assert.equal(patches.length, fixtures.length);
    for (const patch of patches) {
        const candidates = fixtures.filter(source => matchesFind(patch, source));
        assert.equal(candidates.length, 1, `Ambiguous/missing find: ${patch.find}`);
        apply(patch, candidates[0]);
    }
});

test("directory overlay preserves native entries and catalog fetch state", () => {
    const native = { badge_id: 14, name: "Quest" };
    const custom = { badge_id: "customprofiles_self_badge", name: "Custom" };
    const cache = new Map([["self", { catalogFetched: false, badges: new Map([[14, native]]) }]]);
    const Store = run(apply(forHelper("mergeDirectoryBadges"), directory), {
        currentUser: { id: "self" }, cache,
        CustomProfiles: {
            mergeDirectoryBadges(user, existing) { assert.equal(user, undefined); return [...existing, custom]; },
            getDirectoryBadge(id) { return id === custom.badge_id ? custom : undefined; }
        }
    });
    const store = new Store();
    assert.deepEqual([...store.getBadges()], [native, custom]);
    assert.equal(store.getBadgeById(custom.badge_id), custom);
    assert.equal(store.getBadgeById(14), native);
    assert.equal(store.hasCatalogFor("self"), false);
});

test("BadgeAPI and CustomProfiles directory lookup patches coexist in either order", () => {
    const patch = forHelper("getDirectoryBadge");
    const apiPattern = /getBadgeById\((\w+),(\w+)\)\{/;
    const apiReplacement = "$&const vencordBadge=BadgeAPI.getDirectoryBadge($1);if(vencordBadge)return vencordBadge;";
    for (const apiFirst of [true, false]) {
        let source = apiFirst ? directory.replace(apiPattern, apiReplacement) : directory;
        source = apply(patch, source);
        if (!apiFirst) source = source.replace(apiPattern, apiReplacement);
        const custom = { badge_id: "customprofiles_self_badge" }, donor = { badge_id: "vc-donor" };
        const Store = run(source, {
            currentUser: { id: "self" }, cache: new Map(),
            BadgeAPI: { getDirectoryBadge: id => id === "vc-donor" ? donor : undefined },
            CustomProfiles: { mergeDirectoryBadges: (user, badges) => badges, getDirectoryBadge: id => id === custom.badge_id ? custom : undefined }
        });
        assert.equal(new Store().getBadgeById(custom.badge_id), custom);
        assert.equal(new Store().getBadgeById("vc-donor"), donor);
    }
});

test("both badge id resolvers pass local ids through and retain native mappings", () => {
    const { forward, inverse } = run(apply(forHelper("isCustomBadgeId"), resolver), {
        nativeInverse: id => id === 18 ? "account_age" : undefined,
        CustomProfiles: { isCustomBadgeId: id => typeof id === "string" && id.startsWith("customprofiles_") }
    });
    assert.equal(forward("customprofiles_self_badge"), "customprofiles_self_badge");
    assert.equal(inverse("customprofiles_self_badge"), "customprofiles_self_badge");
    assert.equal(forward("staff"), 22);
    assert.equal(forward("account_age"), 18);
    assert.equal(inverse(1), "premium");
    assert.equal(inverse(18), "account_age");
});

test("local visibility and order actions stop before native pending changes", () => {
    const events = [], saved = [];
    const api = run(apply(forHelper("saveBadgeOrder"), actions), {
        dispatch: event => events.push(event),
        CustomProfiles: { saveBadgeOrder: ids => (saved.push(ids), true), saveBadgeVisibility: event => (saved.push(event), true) }
    });
    api.order(["customprofiles_self_badge", 14]);
    api.hidden({ badgeId: "customprofiles_self_badge", hidden: true });
    assert.equal(saved.length, 2);
    assert.equal(events.length, 0);
    const fallback = run(apply(forHelper("saveBadgeOrder"), actions), {
        dispatch: event => events.push(event),
        CustomProfiles: { saveBadgeOrder: () => false, saveBadgeVisibility: () => false }
    });
    fallback.order([18, 14]);
    assert.equal(events.length, 1);
    assert.deepEqual([...events[0].pendingBadgeDisplayOrder], [18, 14]);
});

test("pending settings sanitizer runs before the event is copied into store state", () => {
    const pendingState = {};
    const setPending = run(apply(forHelper("sanitizeBadgeChanges"), pending), {
        pendingState,
        CustomProfiles: { sanitizeBadgeChanges: event => ({ ...event, pendingBadgeDisplayOrder: event.pendingBadgeDisplayOrder.filter(id => typeof id === "number"), pendingBadgeHiddenBadges: event.pendingBadgeHiddenBadges.filter(id => typeof id === "number") }) }
    });
    setPending({ type: "USER_PROFILE_SETTINGS_SET_PENDING_CHANGES", pendingBio: "hello", pendingBadgeDisplayOrder: ["customprofiles_self_badge", 14], pendingBadgeHiddenBadges: [18, "customprofiles_self_badge"] });
    assert.deepEqual([...pendingState["@me"].pendingBadgeDisplayOrder], [14]);
    assert.deepEqual([...pendingState["@me"].pendingBadgeHiddenBadges], [18]);
    assert.equal(pendingState["@me"].pendingBio, "hello");
});

test("synthetic badge details never request or acknowledge nonexistent server badges", async () => {
    const calls = [];
    const patch = patches.find(patch => String(patch.find).includes("BADGE_DIRECTORY_FETCH_START"));
    const api = run(apply(patch, requests), {
        request: (...args) => calls.push(args),
        CustomProfiles: { isCustomBadgeId: id => typeof id === "string" && id.startsWith("customprofiles_"), resolveNativeBadgeId: () => undefined }
    });
    await api.single("customprofiles_self_badge");
    await api.summary("customprofiles_self_badge");
    await api.ack("customprofiles_self_badge");
    assert.equal(calls.length, 0);
    await api.single(18);
    await api.summary(18);
    await api.ack(18);
    assert.equal(calls.length, 3);
});

test("native-backed detail fetches use real family ids without acknowledging spoofed badges", async () => {
    const calls = [];
    const patch = patches.find(patch => String(patch.find).includes("BADGE_DIRECTORY_FETCH_START"));
    const api = run(apply(patch, requests), {
        request: (...args) => calls.push(args),
        CustomProfiles: {
            isCustomBadgeId: id => typeof id === "string" && id.startsWith("customprofiles_"),
            resolveNativeBadgeId: (id, userId) => userId === "self" && id === "customprofiles_self_variety" ? 21 : undefined
        }
    });
    await api.single("customprofiles_self_variety", "self");
    await api.summary("customprofiles_self_variety", "self");
    await api.ack("customprofiles_self_variety");
    await api.single("customprofiles_self_variety", "other");
    assert.deepEqual(plainCalls(calls), [["single", 21, "self"], ["summary", 21, "self"]]);
});

function plainCalls(value) { return JSON.parse(JSON.stringify(value)); }

test("comparison viewer lookup uses the resolved id and preserves the selected badge identity", () => {
    const patch = forHelper("getComparisonBadgeId");
    for (const [badge, expectedId] of [
        [{ badge_id: "customprofiles_self_variety", native_badge_id: 21, custom_profiles_user_id: "self" }, "customprofiles_self_variety"],
        [{ badge_id: "customprofiles_other_variety", native_badge_id: 21, custom_profiles_user_id: "other" }, 21],
        [{ badge_id: 21 }, 21],
        [{ badge_id: "customprofiles_other_own", custom_profiles_user_id: "other" }, "customprofiles_other_own"]
    ]) {
        const calls = [], originalId = badge.badge_id, expected = { owned: true, marker: "viewer badge" };
        const api = run(apply(patch, comparison), {
            subscribe: callback => callback(),
            store: { getBadgeById(id, userId) { calls.push([id, userId]); return expected; } },
            CustomProfiles: {
                getComparisonBadgeId(value, viewerId) {
                    assert.equal(value, badge);
                    assert.equal(viewerId, "self");
                    return expectedId;
                },
                getComparisonLabel: () => undefined
            }
        });
        assert.equal(api.viewerBadge(badge, "self"), expected);
        assert.deepEqual(calls, [[expectedId, "self"]]);
        assert.equal(badge.badge_id, originalId);
        assert.equal(api.viewerBadge(null, "self"), undefined);
        assert.equal(api.viewerBadge(badge, null), undefined);
        assert.equal(calls.length, 1);
    }
});

test("comparison cards use short custom stat labels and retain native fallthrough", () => {
    const patch = forHelper("getComparisonLabel");
    for (const [badge, label, expected] of [
        [{ badge_id: "customprofiles_other_games", info_label: "250 games played" }, "250 games", "250 games"],
        [{ badge_id: "customprofiles_other_hours", info_label: "233 hours of games played" }, "233 hours", "233 hours"],
        [{ badge_id: "customprofiles_other_age", info_label: "10 years, 7 months" }, "10 years, 7 months", "10 years, 7 months"],
        [{ badge_id: "customprofiles_other_custom", info_label: "Custom description" }, undefined, "Custom description"],
        [{ badge_id: 21, info_label: "Real game stat" }, undefined, "Real game stat"],
        [{ badge_id: 1, info_label: "Subscriber since 2020" }, undefined, "tenure"]
    ]) {
        const api = run(apply(patch, comparison), {
            CustomProfiles: {
                getComparisonLabel(value) { assert.equal(value, badge); return label; },
                getComparisonBadgeId: value => value.badge_id
            }
        });
        assert.equal(api.comparisonLabel(badge), expected);
    }
});

test("existing profile and banner patch points still wrap original results", () => {
    const raw = { userId: "self" };
    const Store = run(apply(forHelper("profileHook"), profile), {
        profiles: { self: raw }, members: { self: { guild: raw } },
        CustomProfiles: { profileHook: value => ({ ...value, bio: "custom" }), guildProfileHook: value => ({ ...value, pronouns: "custom" }) }
    });
    assert.equal(new Store().getUserProfile("self").bio, "custom");
    assert.equal(new Store().getGuildMemberProfile("self", "guild").pronouns, "custom");
    const renderBanner = run(apply(forHelper("patchBannerUrl"), banner), { CustomProfiles: { patchBannerUrl: () => "custom-banner" } });
    assert.equal(renderBanner({ displayProfile: { getPreviewBanner: () => "native-banner" } }).result, "custom-banner");
});
