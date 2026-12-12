import { BaseText } from "@components/BaseText";
import { Button } from "@components/Button";
import { Heading } from "@components/Heading";
import { Text } from "@components/Text";
import { DataStore } from "@api/index";
import { definePluginSettings } from "@api/Settings";
import { copyWithToast } from "@utils/discord";
import { isPluginEnabled } from "@api/PluginManager";
import definePlugin, { OptionType } from "@utils/types";
import { User, UserProfile } from "@vencord/discord-types";
import type { AvatarDecorationData, ClanData, DisplayNameStyles, DisplayProfile, Nameplate, ProfileEffect } from "@vencord/discord-types";
import { fluxStores } from "@webpack";
import { ColorPicker, DisplayProfileUtils, GuildMemberStore, IconUtils, OverridePremiumTypeStore, React, SnowflakeUtils, UserStore, UsernameUtils } from "@webpack/common";

const STORE_KEY_PREFIX = "CustomProfiles_data";
const LEGACY_STORE_KEY_PREFIX = "CustomBadges_data";
const PRESETS_STORE_SUFFIX = "_presets";

interface SavedPreset {
    name: string;
    profile: ProfileData;
    savedAt: number;
}

type BadgeType = "nitro" | "boost" | "standard" | "lastmeadow" | "orbs";

interface PresetBadge {
    name: string;
    description: string;
    image: string;
    discordBadgeId?: string;
    discordIcon?: string;
    badgeType: BadgeType;
    link?: string;
}

interface BadgeEntry {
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
    largeImage?: string;
    animatedImage?: string;
    tooltipText?: string;
    statValue?: number;
    statMonths?: number;
    unlockedAt?: number;
    rarity?: number;
}

interface NameplateData {
    asset: string;
    skuId: string;
    label?: string;
    palette?: string;
}

interface PrimaryGuildData {
    identityGuildId: string;
    tag: string;
    badge: string;
    identityEnabled?: boolean;
}

interface ConnectedAccount {
    id: string;
    type: string;
    name: string;
    verified: boolean;
}

interface DisplayNameStyleData {
    font_id: number;
    effect_id: number;
    colors: number[];
}

interface ProfileEffectData {
    skuId: string;
    title?: string;
    description?: string;
    reducedMotionSrc?: string;
    staticFrameSrc?: string;
    thumbnailPreviewSrc?: string;
    effectsJson?: string;
}

interface ProfileData {
    enabled: boolean;
    badges: BadgeEntry[];
    badgeDisplayOrder: string[];
    hiddenBadgeIds: string[];
    visibleBadgeIds: string[];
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
    nick: string | null;
    avatarDecoration: { asset: string; skuId: string; } | null;
    nameplate: NameplateData | null;
    profileEffect: ProfileEffectData | null;
    displayNameStyles: DisplayNameStyleData | null;
    primaryGuild: PrimaryGuildData | null;
    connectedAccounts: ConnectedAccount[];
}

const DEFAULT_THEME: [number, number] = [0x5865f2, 0xeb459e];

const DEFAULT_PROFILE: ProfileData = {
    enabled: true,
    badges: [],
    badgeDisplayOrder: [],
    hiddenBadgeIds: [],
    visibleBadgeIds: [],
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
    nick: null,
    avatarDecoration: null,
    nameplate: null,
    profileEffect: null,
    displayNameStyles: null,
    primaryGuild: null,
    connectedAccounts: [],
};

const GUILD_TAG_BADGES = [
    { id: "12", name: "Guild Tag 12", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/12.svg" },
    { id: "13", name: "Guild Tag 13", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/13.svg" },
    { id: "14", name: "Guild Tag 14", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/14.svg" },
    { id: "15", name: "Guild Tag 15", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/15.svg" },
    { id: "16", name: "Guild Tag 16", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/16.svg" },
    { id: "17", name: "Guild Tag 17", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/17.svg" },
    { id: "18", name: "Guild Tag 18", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/18.svg" },
    { id: "19", name: "Guild Tag 19", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/19.svg" },
    { id: "20", name: "Guild Tag 20", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/20.svg" },
    { id: "21", name: "Guild Tag 21", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/21.svg" },
    { id: "22", name: "Guild Tag 22", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/22.svg" },
    { id: "23", name: "Guild Tag 23", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/23.svg" },
    { id: "24", name: "Guild Tag 24", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/24.svg" },
    { id: "25", name: "Guild Tag 25", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/25.svg" },
    { id: "26", name: "Guild Tag 26", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/26.svg" },
    { id: "27", name: "Guild Tag 27", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/27.svg" },
    { id: "28", name: "Guild Tag 28", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/28.svg" },
    { id: "29", name: "Guild Tag 29", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/29.svg" },
    { id: "30", name: "Guild Tag 30", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/30.svg" },
    { id: "31", name: "Guild Tag 31", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/31.svg" },
    { id: "32", name: "Guild Tag 32", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/32.svg" },
    { id: "33", name: "Guild Tag 33", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/33.svg" },
    { id: "34", name: "Guild Tag 34", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/34.svg" },
    { id: "35", name: "Guild Tag 35", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/35.svg" },
    { id: "36", name: "Guild Tag 36", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/36.svg" },
    { id: "37", name: "Guild Tag 37", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/37.svg" },
    { id: "38", name: "Guild Tag 38", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/38.svg" },
    { id: "39", name: "Guild Tag 39", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/39.svg" },
    { id: "40", name: "Guild Tag 40", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/40.svg" },
    { id: "41", name: "Guild Tag 41", image: "https://cdn.jsdelivr.net/gh/mezotv/discord-badges@main/assets/guilds/41.svg" },
];

const PRESETS: { category: string; badges: PresetBadge[]; }[] = [
    {
        category: "General",
        badges: [
            { name: "Discord Staff", description: "Discord Staff", image: "https://cdn.discordapp.com/badge-icons/5e74e9b61934fc1f67c65515d1f7e60d.png", discordBadgeId: "staff", discordIcon: "5e74e9b61934fc1f67c65515d1f7e60d", badgeType: "standard", link: "https://discord.com/company" },
            { name: "Partnered Server Owner", description: "Partnered Server Owner", image: "https://cdn.discordapp.com/badge-icons/3f9748e53446a137a052f3454e2de41e.png", discordBadgeId: "partner", discordIcon: "3f9748e53446a137a052f3454e2de41e", badgeType: "standard", link: "https://discord.com/partners" },
            { name: "HypeSquad Events", description: "HypeSquad Events", image: "https://cdn.discordapp.com/badge-icons/bf01d1073931f921909045f3a39fd264.png", discordBadgeId: "hypesquad", discordIcon: "bf01d1073931f921909045f3a39fd264", badgeType: "standard" },
            { name: "HypeSquad Bravery", description: "HypeSquad Bravery", image: "https://cdn.discordapp.com/badge-icons/8a88d63823d8a71cd5e390baa45efa02.png", discordBadgeId: "hypesquad_house_1", discordIcon: "8a88d63823d8a71cd5e390baa45efa02", badgeType: "standard" },
            { name: "HypeSquad Brilliance", description: "HypeSquad Brilliance", image: "https://cdn.discordapp.com/badge-icons/011940fd013da3f7fb926e4a1cd2e618.png", discordBadgeId: "hypesquad_house_2", discordIcon: "011940fd013da3f7fb926e4a1cd2e618", badgeType: "standard" },
            { name: "HypeSquad Balance", description: "HypeSquad Balance", image: "https://cdn.discordapp.com/badge-icons/3aa41de486fa12454c3761e8e223442e.png", discordBadgeId: "hypesquad_house_3", discordIcon: "3aa41de486fa12454c3761e8e223442e", badgeType: "standard" },
            { name: "Bug Hunter (Tier 1)", description: "Discord Bug Hunter", image: "https://cdn.discordapp.com/badge-icons/2717692c7dca7289b35297368a940dd0.png", discordBadgeId: "bug_hunter_level_1", discordIcon: "2717692c7dca7289b35297368a940dd0", badgeType: "standard" },
            { name: "Bug Hunter (Tier 2)", description: "Discord Bug Hunter", image: "https://cdn.discordapp.com/badge-icons/848f79194d4be5ff5f81505cbd0ce1e6.png", discordBadgeId: "bug_hunter_level_2", discordIcon: "848f79194d4be5ff5f81505cbd0ce1e6", badgeType: "standard" },
            { name: "Early Supporter", description: "Early Supporter", image: "https://cdn.discordapp.com/badge-icons/7060786766c9c840eb3019e725d2b358.png", discordBadgeId: "early_supporter", discordIcon: "7060786766c9c840eb3019e725d2b358", badgeType: "standard" },
            { name: "Gifting Patron", description: "Gifting Patron", image: "https://cdn.discordapp.com/badge-icons/ac305d1b9481f312ce4419e7f8296558.png", discordBadgeId: "gifting_patron", discordIcon: "ac305d1b9481f312ce4419e7f8296558", badgeType: "standard" },
            { name: "Gifting Champion", description: "Gifting Champion", image: "https://cdn.discordapp.com/badge-icons/8b7792c4f65953d3ff564f23429cb79e.png", discordBadgeId: "gifting_champion", discordIcon: "8b7792c4f65953d3ff564f23429cb79e", badgeType: "standard" },
            { name: "Gifting Luminary", description: "Gifting Luminary", image: "https://cdn.discordapp.com/badge-icons/3119f5504b2cd09576a323908c7c3517.png", discordBadgeId: "gifting_luminary", discordIcon: "3119f5504b2cd09576a323908c7c3517", badgeType: "standard" },
            { name: "Gifting Icon", description: "Gifting Icon", image: "https://cdn.discordapp.com/badge-icons/64f2413c9b9803661322aaad25826b62.png", discordBadgeId: "gifting_icon", discordIcon: "64f2413c9b9803661322aaad25826b62", badgeType: "standard" },
            { name: "Gifting Hero", description: "Gifting Hero", image: "https://cdn.discordapp.com/badge-icons/77d65b1f210014a11eb1582ee06ab684.png", discordBadgeId: "gifting_hero", discordIcon: "77d65b1f210014a11eb1582ee06ab684", badgeType: "standard" },
            { name: "Gifting Legend", description: "Gifting Legend", image: "https://cdn.discordapp.com/badge-icons/7fe346cfc5da1340087d8759a9e7a395.png", discordBadgeId: "gifting_legend", discordIcon: "7fe346cfc5da1340087d8759a9e7a395", badgeType: "standard" },
            { name: "Early Verified Bot Developer", description: "Early Verified Bot Developer", image: "https://cdn.discordapp.com/badge-icons/6df5892e0f35b051f8b61eace34f4967.png", discordBadgeId: "verified_developer", discordIcon: "6df5892e0f35b051f8b61eace34f4967", badgeType: "standard" },
            { name: "Active Developer", description: "Active Developer", image: "https://cdn.discordapp.com/badge-icons/6bdc42827a38498929a4920da12695d9.png", discordBadgeId: "active_developer", discordIcon: "6bdc42827a38498929a4920da12695d9", badgeType: "standard" },
            { name: "Moderator Alumni", description: "Moderator Programs Alumni", image: "https://cdn.discordapp.com/badge-icons/fee1624003e2fee35cb398e125dc479b.png", discordBadgeId: "certified_moderator", discordIcon: "fee1624003e2fee35cb398e125dc479b", badgeType: "standard" },
            { name: "Nitro", description: "Discord Nitro", image: "https://cdn.discordapp.com/badge-icons/2ba85e8026a8614b640c2837bcdfe21b.png", discordBadgeId: "premium", discordIcon: "2ba85e8026a8614b640c2837bcdfe21b", badgeType: "nitro", link: "https://discord.com/settings/premium" },
            { name: "Nitro (New Look)", description: "Discord Nitro", image: "https://cdn.discordapp.com/assets/content/f61ddf640d11d9bdfaf9de265eb862edf28986b659e545f293b54adf229433af.svg", badgeType: "standard", link: "https://discord.com/nitro" },
            { name: "Completed a Quest", description: "Completed a Quest", image: "https://cdn.discordapp.com/badge-icons/7d9ae358c8c5e118768335dbe68b4fb8.png", discordBadgeId: "quest_completed", discordIcon: "7d9ae358c8c5e118768335dbe68b4fb8", badgeType: "standard" },
            { name: "Legacy Username", description: "Originally known as", image: "https://cdn.discordapp.com/badge-icons/6de6d34650760ba5551a79732e98ed60.png", discordBadgeId: "legacy_username", discordIcon: "6de6d34650760ba5551a79732e98ed60", badgeType: "standard" },
            { name: "Last Meadow Online", description: "Level 1 Reached", image: "https://cdn.discordapp.com/badge-icons/ca105ad9cfc8580c765101d17bbb2323.png", badgeType: "lastmeadow" },
            { name: "Orbs Apprentice", description: "Apprentice", image: "https://cdn.discordapp.com/badge-icons/83d8a1eb09a8d64e59233eec5d4d5c2d.png", badgeType: "orbs" },
        ]
    },
    {
        category: "Nitro Subscription Tiers",
        badges: [
            { name: "Nitro Bronze (1 Month)", description: "Nitro Subscriber (1 Month)", image: "https://cdn.discordapp.com/badge-icons/4f33c4a9c64ce221936bd256c356f91f.png", discordBadgeId: "premium_tenure_1_month_v2", discordIcon: "4f33c4a9c64ce221936bd256c356f91f", badgeType: "nitro", link: "https://discord.com/settings/premium" },
            { name: "Nitro Silver (3 Months)", description: "Nitro Subscriber (3 Months)", image: "https://cdn.discordapp.com/badge-icons/4514fab914bdbfb4ad2fa23df76121a6.png", discordBadgeId: "premium_tenure_3_month_v2", discordIcon: "4514fab914bdbfb4ad2fa23df76121a6", badgeType: "nitro", link: "https://discord.com/settings/premium" },
            { name: "Nitro Gold (6 Months)", description: "Nitro Subscriber (6 Months)", image: "https://cdn.discordapp.com/badge-icons/2895086c18d5531d499862e41d1155a6.png", discordBadgeId: "premium_tenure_6_month_v2", discordIcon: "2895086c18d5531d499862e41d1155a6", badgeType: "nitro", link: "https://discord.com/settings/premium" },
            { name: "Nitro Platinum (12 Months)", description: "Nitro Subscriber (12 Months)", image: "https://cdn.discordapp.com/badge-icons/0334688279c8359120922938dcb1d6f8.png", discordBadgeId: "premium_tenure_12_month_v2", discordIcon: "0334688279c8359120922938dcb1d6f8", badgeType: "nitro", link: "https://discord.com/settings/premium" },
            { name: "Nitro Diamond (24 Months)", description: "Nitro Subscriber (24 Months)", image: "https://cdn.discordapp.com/badge-icons/0d61871f72bb9a33a7ae568c1fb4f20a.png", discordBadgeId: "premium_tenure_24_month_v2", discordIcon: "0d61871f72bb9a33a7ae568c1fb4f20a", badgeType: "nitro", link: "https://discord.com/settings/premium" },
            { name: "Nitro Emerald (36 Months)", description: "Nitro Subscriber (36 Months)", image: "https://cdn.discordapp.com/badge-icons/11e2d339068b55d3a506cff34d3780f3.png", discordBadgeId: "premium_tenure_36_month_v2", discordIcon: "11e2d339068b55d3a506cff34d3780f3", badgeType: "nitro", link: "https://discord.com/settings/premium" },
            { name: "Nitro Ruby (60 Months)", description: "Nitro Subscriber (60 Months)", image: "https://cdn.discordapp.com/badge-icons/cd5e2cfd9d7f27a8cdcd3e8a8d5dc9f4.png", discordBadgeId: "premium_tenure_60_month_v2", discordIcon: "cd5e2cfd9d7f27a8cdcd3e8a8d5dc9f4", badgeType: "nitro", link: "https://discord.com/settings/premium" },
            { name: "Nitro Opal (72+ Months)", description: "Nitro Subscriber (72+ Months)", image: "https://cdn.discordapp.com/badge-icons/5b154df19c53dce2af92c9b61e6be5e2.png", discordBadgeId: "premium_tenure_72_month_v2", discordIcon: "5b154df19c53dce2af92c9b61e6be5e2", badgeType: "nitro", link: "https://discord.com/settings/premium" },
        ]
    },
    {
        category: "Server Boost Tiers",
        badges: [
            { name: "Server Boost (1 Month)", description: "Server Boosting (1 Month)", image: "https://cdn.discordapp.com/badge-icons/51040c70d4f20a921ad6674ff86fc95c.png", discordBadgeId: "guild_booster_lvl1", discordIcon: "51040c70d4f20a921ad6674ff86fc95c", badgeType: "boost", link: "https://discord.com/settings/premium" },
            { name: "Server Boost (2 Months)", description: "Server Boosting (2 Months)", image: "https://cdn.discordapp.com/badge-icons/0e4080d1d333bc7ad29ef6528b6f2fb7.png", discordBadgeId: "guild_booster_lvl2", discordIcon: "0e4080d1d333bc7ad29ef6528b6f2fb7", badgeType: "boost", link: "https://discord.com/settings/premium" },
            { name: "Server Boost (3 Months)", description: "Server Boosting (3 Months)", image: "https://cdn.discordapp.com/badge-icons/72bed924410c304dbe3d00a6e593ff59.png", discordBadgeId: "guild_booster_lvl3", discordIcon: "72bed924410c304dbe3d00a6e593ff59", badgeType: "boost", link: "https://discord.com/settings/premium" },
            { name: "Server Boost (6 Months)", description: "Server Boosting (6 Months)", image: "https://cdn.discordapp.com/badge-icons/df199d2050d3ed4ebf84d64ae83989f8.png", discordBadgeId: "guild_booster_lvl4", discordIcon: "df199d2050d3ed4ebf84d64ae83989f8", badgeType: "boost", link: "https://discord.com/settings/premium" },
            { name: "Server Boost (9 Months)", description: "Server Boosting (9 Months)", image: "https://cdn.discordapp.com/badge-icons/996b3e870e8a22ce519b3a50e6bdd52f.png", discordBadgeId: "guild_booster_lvl5", discordIcon: "996b3e870e8a22ce519b3a50e6bdd52f", badgeType: "boost", link: "https://discord.com/settings/premium" },
            { name: "Server Boost (1 Year)", description: "Server Boosting (1 Year)", image: "https://cdn.discordapp.com/badge-icons/991c9f39ee33d7537d9f408c3e53141e.png", discordBadgeId: "guild_booster_lvl6", discordIcon: "991c9f39ee33d7537d9f408c3e53141e", badgeType: "boost", link: "https://discord.com/settings/premium" },
            { name: "Server Boost (1 Year 3 Months)", description: "Server Boosting (1 Year 3 Months)", image: "https://cdn.discordapp.com/badge-icons/cb3ae83c15e970e8f3d410bc62cb8b99.png", discordBadgeId: "guild_booster_lvl7", discordIcon: "cb3ae83c15e970e8f3d410bc62cb8b99", badgeType: "boost", link: "https://discord.com/settings/premium" },
            { name: "Server Boost (1 Year 6 Months)", description: "Server Boosting (1 Year 6 Months)", image: "https://cdn.discordapp.com/badge-icons/7142225d31238f6387d9f09efaa02759.png", discordBadgeId: "guild_booster_lvl8", discordIcon: "7142225d31238f6387d9f09efaa02759", badgeType: "boost", link: "https://discord.com/settings/premium" },
            { name: "Server Boost (2 Years)", description: "Server Boosting (2 Years)", image: "https://cdn.discordapp.com/badge-icons/ec92202290b48d0879b7413d2dde3bab.png", discordBadgeId: "guild_booster_lvl9", discordIcon: "ec92202290b48d0879b7413d2dde3bab", badgeType: "boost", link: "https://discord.com/settings/premium" },
        ]
    },
    {
        category: "Bot Badges",
        badges: [
            { name: "Supports Commands", description: "Supports Commands", image: "https://cdn.discordapp.com/badge-icons/6f9e37f9029ff57aef81db857890005e.png", discordBadgeId: "bot_commands", discordIcon: "6f9e37f9029ff57aef81db857890005e", badgeType: "standard" },
            { name: "Uses Automod", description: "Uses Automod", image: "https://cdn.discordapp.com/badge-icons/f2459b691ac7453ed6039bbcfaccbfcd.png", discordBadgeId: "automod", discordIcon: "f2459b691ac7453ed6039bbcfaccbfcd", badgeType: "standard" },
            { name: "Premium App", description: "This server has App Name premium", image: "https://cdn.discordapp.com/badge-icons/d2010c413a8da2208b7e4f35bd8cd4ac.png", badgeType: "standard" },
        ]
    },
    {
        category: "Account Age",
        badges: [
            { name: "Account Age: Seed", description: "Having a Discord account for 1 year", image: "https://cdn.discordapp.com/assets/content/dda73966211a0c16533f8fcd9f1f27c27a628ef562927270e79df9b9c5e6cb12.svg", badgeType: "standard" },
            { name: "Account Age: Sprout", description: "Having a Discord account for 2 years", image: "https://cdn.discordapp.com/assets/content/74e1884f930b0d69986f92aeea77d3ff3d3d00c540f386b63e6ebb382d5e927d.svg", badgeType: "standard" },
            { name: "Account Age: Sapling", description: "Having a Discord account for 3 years", image: "https://cdn.discordapp.com/assets/content/217dab12dcb72d4c95f2863e9dddd5c42003345a001684ea55a736172f32eea1.svg", badgeType: "standard" },
            { name: "Account Age: Bud", description: "Having a Discord account for 4 years", image: "https://cdn.discordapp.com/assets/content/26b89419a4f562ab31a1a72eac04833aa1026af937f1d53c088ec258df3db84b.svg", badgeType: "standard" },
            { name: "Account Age: Blossom", description: "Having a Discord account for 5 years", image: "https://cdn.discordapp.com/assets/content/1db184b6d10a61a37dc30efdc74d587560fac5291c8bb329977e93bb5a312602.svg", badgeType: "standard" },
            { name: "Account Age: Redwood", description: "Having a Discord account for 6 years", image: "https://cdn.discordapp.com/assets/content/6b0f2ed5be272942eeabea3a0289027d164c7b1ce6a76166d1c928a57db762c5.svg", badgeType: "standard" },
            { name: "Account Age: Sequoia", description: "Having a Discord account for 7 years", image: "https://cdn.discordapp.com/assets/content/c095e3e73591843a22dc979d1fcfe3d6cf6841d1f51387d208d19f8bed01deb7.svg", badgeType: "standard" },
            { name: "Account Age: Bristlecone", description: "Having a Discord account for 8 years", image: "https://cdn.discordapp.com/assets/content/867feeff5acd481c80bae557c586718fb5390bbaaa1cbde55fae296a7884e799.svg", badgeType: "standard" },
            { name: "Account Age: Stromatolite", description: "Having a Discord account for 9 years", image: "https://cdn.discordapp.com/assets/content/a6f4c487be2aa012f41f1fba40e664f914ede9251f4b967d890ab5c065a29fb7.svg", badgeType: "standard" },
            { name: "Account Age: Primordial", description: "Having a Discord account for 10+ years", image: "https://cdn.discordapp.com/assets/content/1d8caace0299b12bcc469c35ce927e838abd9c645a22fe7c556f4394e57fa79b.svg", badgeType: "standard" },
        ]
    },
    {
        category: "Streaming",
        badges: [
            { name: "Streaming: Newcomer", description: "Stream to other users for 1 hour", image: "https://cdn.discordapp.com/assets/content/c56b451e3bf04181182c2529e9bd3659e569ea80f582858090007f0752401b38.svg", badgeType: "standard" },
            { name: "Streaming: Fledgling", description: "Stream to other users for 5 hours", image: "https://cdn.discordapp.com/assets/content/2e25ba794f6f371ea0f52eb2d3c8fb2b04094a56f388515e13a9bd6d7949a018.svg", badgeType: "standard" },
            { name: "Streaming: Breakout", description: "Stream to other users for 20 hours", image: "https://cdn.discordapp.com/assets/content/4e847b4dca20fbf1c56d3a47cac3c9204f02113c9d5a270ebebdf12909c75848.svg", badgeType: "standard" },
            { name: "Streaming: Standout", description: "Stream to other users for 75 hours", image: "https://cdn.discordapp.com/assets/content/27d0e6939f13dcf113243fc9eac642b15e9764ad891e06c5ed78d45a17678582.svg", badgeType: "standard" },
            { name: "Streaming: Trendsetter", description: "Stream to other users for 150 hours", image: "https://cdn.discordapp.com/assets/content/af681483be2035f14b0f2bfe2e25a8944c97149172938888ca1008edbe037aad.svg", badgeType: "standard" },
            { name: "Streaming: Headliner", description: "Stream to other users for 300 hours", image: "https://cdn.discordapp.com/assets/content/e69a0c86a476c9782ea1d3e7b5ba308eec3d9d6a3eae6ab8af3180f67d16b468.svg", badgeType: "standard" },
            { name: "Streaming: Star", description: "Stream to other users for 500 hours", image: "https://cdn.discordapp.com/assets/content/06b6206db966635cf626651bdb94eacce5a23ab05dc7f600f7d31aa482b2058c.svg", badgeType: "standard" },
            { name: "Streaming: Sensation", description: "Stream to other users for 1,000 hours", image: "https://cdn.discordapp.com/assets/content/1a3b9120ecd64c342083c37980b225d29ebf4544da6ab546c9268f87904c9dfe.svg", badgeType: "standard" },
            { name: "Streaming: Visionary", description: "Stream to other users for 2,000 hours", image: "https://cdn.discordapp.com/assets/content/85f714b90ed3ceb1e00e1f2069bf3ebd564962fa940c92540061537a045e54ab.svg", badgeType: "standard" },
            { name: "Streaming: Phenomenon", description: "Stream to other users for 5,000+ hours", image: "https://cdn.discordapp.com/assets/content/61331d04b7a9542b38bfa59583360c0b9b93c6496a04f99c0ab37fa1d83ec58a.svg", badgeType: "standard" },
        ]
    },
    {
        category: "Game Time",
        badges: [
            { name: "Game Time: Casual", description: "Play 1 hour of detectable PC games with Discord open", image: "https://cdn.discordapp.com/assets/content/b75fcc4dd1c65dfd4169a203e21023453fd6fe853c9b5c1fd839781fda98e80d.svg", badgeType: "standard" },
            { name: "Game Time: Recreational", description: "Play 5 hours of detectable PC games with Discord open", image: "https://cdn.discordapp.com/assets/content/f0f32cb2a0003475e443b76a7a2baf454356953ecb84195c7a08c3ce2fd95b70.svg", badgeType: "standard" },
            { name: "Game Time: Dedicated", description: "Play 20 hours of detectable PC games with Discord open", image: "https://cdn.discordapp.com/assets/content/e0c82f41bcad94a2a52713800fbef7687d0d2c6a6066b09d5e5876156d086e1a.svg", badgeType: "standard" },
            { name: "Game Time: Committed", description: "Play 75 hours of detectable PC games with Discord open", image: "https://cdn.discordapp.com/assets/content/16f2aeb7465c99efce4d67d9333e3ddcf7435d6e60d2f5f93dc0c07bc7c5a69b.svg", badgeType: "standard" },
            { name: "Game Time: Serious", description: "Play 150 hours of detectable PC games with Discord open", image: "https://cdn.discordapp.com/assets/content/ba26e83fa68189b41837184e38706f41c288dd29ffba266035d1a5ad9adbae22.svg", badgeType: "standard" },
            { name: "Game Time: Devoted", description: "Play 300 hours of detectable PC games with Discord open", image: "https://cdn.discordapp.com/assets/content/851b194288f1913ece6c8d99976519e48210580d6f42d994f21e37801611ad54.svg", badgeType: "standard" },
            { name: "Game Time: Seasoned", description: "Play 500 hours of detectable PC games with Discord open", image: "https://cdn.discordapp.com/assets/content/8b10f5c0c30abbd521be5afc2e0dd4ec6da18bfbc689f06d93a51d06577cd84a.svg", badgeType: "standard" },
            { name: "Game Time: Ironclad", description: "Play 1,000 hours of detectable PC games with Discord open", image: "https://cdn.discordapp.com/assets/content/d705628490898f2cc22d669cf8b415bc03fed1ddaf98a2a8cbd97442a509293c.svg", badgeType: "standard" },
            { name: "Game Time: Unshakeable", description: "Play 2,000 hours of detectable PC games with Discord open", image: "https://cdn.discordapp.com/assets/content/2bddcbc9f9959dab805eb7196c8112ce9dc68b09766c8193ab499b1870e44ac7.svg", badgeType: "standard" },
            { name: "Game Time: Eternal", description: "Play 5,000+ hours of detectable PC games with Discord open", image: "https://cdn.discordapp.com/assets/content/457ce4e657f0ced23197891cc3d75b7de29cafa065cdb8cbb81060ac0e63b07f.svg", badgeType: "standard" },
        ]
    },
    {
        category: "Game Variety",
        badges: [
            { name: "Game Variety: Sampler", description: "Play 2 detectable PC games with Discord open", image: "https://cdn.discordapp.com/assets/content/ed18d5976c01a4ea19f5a13af08f0547582405cbe48b098b0822e352b8e0a822.svg", badgeType: "standard" },
            { name: "Game Variety: Dabbler", description: "Play 5 detectable PC games with Discord open", image: "https://cdn.discordapp.com/assets/content/e450d5279537db06ee47a104af520b884adaa7ffc3ef2627157526bf1c58e840.svg", badgeType: "standard" },
            { name: "Game Variety: Enthusiast", description: "Play 10 detectable PC games with Discord open", image: "https://cdn.discordapp.com/assets/content/158a9d91b8ca9e96d4afeee38cd640fc51483a8196edb9af0c26e44727acafae.svg", badgeType: "standard" },
            { name: "Game Variety: Ranger", description: "Play 15 detectable PC games with Discord open", image: "https://cdn.discordapp.com/assets/content/9e491942070007f64011ae4fc478926b96433698c07621fc43bafdd5efe83912.svg", badgeType: "standard" },
            { name: "Game Variety: Explorer", description: "Play 20 detectable PC games with Discord open", image: "https://cdn.discordapp.com/assets/content/e25fc55814262150e154ddb1a2b55fc5ed8ed5ba2ff1a22a33d4a41e651e370a.svg", badgeType: "standard" },
            { name: "Game Variety: Adventurer", description: "Play 30 detectable PC games with Discord open", image: "https://cdn.discordapp.com/assets/content/542d5277e0001ea738d5eb57b247dcab9ce6e0c29493d5892203f6258fde55b9.svg", badgeType: "standard" },
            { name: "Game Variety: Voyager", description: "Play 40 detectable PC games with Discord open", image: "https://cdn.discordapp.com/assets/content/082e693cb9ce98b81af618978d449409efc6522b061bc0eac6e88a949fd888c6.svg", badgeType: "standard" },
            { name: "Game Variety: Maverick", description: "Play 60 detectable PC games with Discord open", image: "https://cdn.discordapp.com/assets/content/6fc242e9e8259c471a5e4599cd09af5476e622a572ff235883173913bf506103.svg", badgeType: "standard" },
            { name: "Game Variety: Polymath", description: "Play 80 detectable PC games with Discord open", image: "https://cdn.discordapp.com/assets/content/be9a4d119b8e0d7fc1df7e5a12081332637cb9c978a90377cb9c930500b2fbe6.svg", badgeType: "standard" },
            { name: "Game Variety: Universalist", description: "Play 100+ detectable PC games with Discord open", image: "https://cdn.discordapp.com/assets/content/fcc34d343451505c642f3397cec2669a2de3a4a410fb968f794b3a1a0dcd1728.svg", badgeType: "standard" },
        ]
    }
];

const NITRO_TIER_ORDER = [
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

const BOOST_TIER_ORDER = [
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

let cachedProfile: ProfileData = { ...DEFAULT_PROFILE };
const remoteProfiles = new Map<string, ProfileData>();
const mergedProfileCache = new Map<string, { input: UserProfile; merged: UserProfile; }>();
const mergedGuildProfileCache = new Map<string, { input: UserProfile; merged: UserProfile; }>();
let profileOwnerId: string | null = null;
let syncIntervalId: ReturnType<typeof setInterval> | null = null;
let originalExtractTimestamp: ((id: string) => number) | null = null;
let appliedPremiumOverride = false;
let iconUtilsAvatarPatched = false;
let originalIconUtilsGetUserAvatarURL: ((user: User, canAnimate?: boolean, size?: number, format?: string) => string) | null = null;
let originalIconUtilsGetGuildMemberAvatarURLSimple: ((config: {
    guildId: string;
    userId: string;
    avatar: string;
    canAnimate?: boolean;
    size?: number;
}) => string) | null = null;
let originalIconUtilsGetGuildMemberAvatarURL: typeof IconUtils.getGuildMemberAvatarURL | null = null;
let originalIconUtilsGetUserAvatarSource: ((user: User, canAnimate?: boolean, size?: number, format?: string) => { uri: string; }) | null = null;
let originalIconUtilsGetGuildMemberAvatarSource: ((config: {
    guildId: string;
    userId: string;
    avatar: string;
    canAnimate?: boolean;
    size?: number;
}) => { uri: string; }) | null = null;
let avatarOverrideRevision = 0;
let originalUserGetAvatarURL: ((guildId?: string | null, size?: number, canAnimate?: boolean, format?: string) => string) | null = null;
let originalUserGetAvatarSource: ((guildId?: string | null) => { uri: string; }) | null = null;
let patchedUserClass: {
    prototype: {
        getAvatarURL: (guildId?: string | null, size?: number, canAnimate?: boolean, format?: string) => string;
        getAvatarSource?: (guildId?: string | null) => { uri: string; };
    };
} | null = null;
let tagPatchedUserClass: { prototype: object; } | null = null;
let originalUserTagGetter: ((this: User) => string) | null = null;
let createdAtPatchedUserClass: { prototype: object; } | null = null;
let originalUserCreatedAtGetter: ((this: User) => Date) | null = null;
let usernameUtilsPatched = false;
let originalGetGlobalName: ((user: User) => string) | null = null;
let originalGetName: ((user: User) => string) | null = null;
let originalGetFormattedName: ((user: User, useTagInsteadOfUsername?: boolean) => string) | null = null;
let displayProfileUtilsPatched = false;
let originalGetDisplayProfile: ((userId: string, guildId?: string, customStores?: unknown) => DisplayProfile | null) | null = null;
let originalUseDisplayProfile: ((userId: string, guildId?: string, customStores?: unknown) => DisplayProfile | null) | null = null;
let cachedPremiumSince: Date | null = null;
let cachedPremiumGuildSince: Date | null = null;
let cachedPremiumSinceMs = -1;
let cachedPremiumGuildSinceMs = -1;
let userStorePatched = false;
let originalGetCurrentUser: (() => User) | null = null;
let originalGetUser: ((id: string) => User) | null = null;
let originalGetMember: typeof GuildMemberStore.getMember | null = null;

const inputStyle: React.CSSProperties = {
    background: "var(--background-tertiary)",
    color: "var(--text-normal)",
    border: "1px solid var(--background-modifier-accent)",
    borderRadius: "4px",
    padding: "6px 8px",
    width: "100%",
    boxSizing: "border-box",
    fontSize: "14px",
    marginBottom: "4px"
};

const textareaStyle: React.CSSProperties = {
    ...inputStyle,
    minHeight: "72px",
    resize: "vertical",
};

function getStoreKey(userId: string): string {
    return `${STORE_KEY_PREFIX}_${userId}`;
}

function getLegacyStoreKey(userId: string): string {
    return `${LEGACY_STORE_KEY_PREFIX}_${userId}`;
}

function getPresetsStoreKey(userId: string): string {
    return `${STORE_KEY_PREFIX}${PRESETS_STORE_SUFFIX}_${userId}`;
}

function trimOrNull(value: string): string | null {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
}

function valueOrNull(value: string): string | null {
    return value.length > 0 ? value : null;
}

function parseNum(value: string): number | null {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
}

function isEnabled(): boolean {
    return cachedProfile.enabled !== false;
}

function getEffectiveProfile(userId: string | undefined | null): ProfileData | null {
    if (!userId) return null;
    const id = String(userId);
    if (profileOwnerId && id === profileOwnerId) {
        if (!isEnabled()) return null;
        return cachedProfile;
    }
    if (settings.store.showOriginalProfiles) return null;
    const remote = remoteProfiles.get(id);
    if (!remote || remote.enabled === false) return null;
    return remote;
}

function getSyncApiBase(): string | null {
    const url = settings.store.apiUrl?.trim();
    if (!settings.store.syncEnabled || !url) return null;
    return url.replace(/\/$/, "");
}

async function fetchRemoteProfiles() {
    const base = getSyncApiBase();
    if (!base) return;

    try {
        const res = await fetch(`${base}/profiles`, { cache: "no-cache" });
        if (!res.ok) return;

        const data = await res.json();
        const profiles = data.profiles ?? data.users ?? data;
        if (!profiles || typeof profiles !== "object" || Array.isArray(profiles)) return;

        remoteProfiles.clear();
        for (const [id, raw] of Object.entries(profiles)) {
            if (profileOwnerId && id === profileOwnerId) continue;
            remoteProfiles.set(id, normalizeProfileData(raw));
        }
        invalidateProfileCaches();
        updateRuntimeHooks();
    } catch (e) {
        console.error("[CustomProfiles] fetch failed", e);
    }
}

async function uploadProfile(userId: string, profile: ProfileData) {
    const base = getSyncApiBase();
    if (!base) return;

    try {
        await fetch(`${base}/profiles/${userId}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(profile),
        });
    } catch (e) {
        console.error("[CustomProfiles] upload failed", e);
    }
}

function startSyncInterval() {
    if (syncIntervalId) clearInterval(syncIntervalId);
    syncIntervalId = setInterval(() => {
        fetchRemoteProfiles().catch(e => console.error("[CustomProfiles] fetch failed", e));
    }, 1000 * 60 * 5);
}

function stopSyncInterval() {
    if (!syncIntervalId) return;
    clearInterval(syncIntervalId);
    syncIntervalId = null;
}

function normalizeDisplayNameStyles(data: DisplayNameStyleData | null | undefined): DisplayNameStyles | null {
    if (!data) return null;
    if (!Number.isFinite(data.font_id) || !Number.isFinite(data.effect_id)) return null;
    return {
        font_id: data.font_id,
        effect_id: data.effect_id,
        colors: Array.isArray(data.colors) ? data.colors : [],
    };
}

function buildProfileEffect(data: ProfileEffectData | null): ProfileEffect | null {
    if (!data?.skuId) return null;
    let effects: ProfileEffect["effects"];
    if (data.effectsJson) {
        try {
            effects = JSON.parse(data.effectsJson);
        } catch {
            effects = undefined;
        }
    }
    return {
        skuId: data.skuId,
        title: data.title,
        description: data.description,
        reducedMotionSrc: data.reducedMotionSrc,
        staticFrameSrc: data.staticFrameSrc,
        thumbnailPreviewSrc: data.thumbnailPreviewSrc,
        effects,
        type: 1,
    };
}

function buildNameplate(data: NameplateData | null): Nameplate | null {
    if (!data?.asset || !data.skuId) return null;
    return {
        asset: data.asset,
        skuId: data.skuId,
        label: data.label ?? "",
        palette: data.palette ?? "",
        type: 2,
    };
}

function buildAvatarDecoration(data: { asset: string; skuId: string; } | null): AvatarDecorationData | null {
    if (!data?.asset || !data.skuId) return null;
    return {
        asset: data.asset,
        skuId: data.skuId,
        expires_at: null,
    };
}

function buildPrimaryGuild(data: PrimaryGuildData | null): ClanData | null {
    if (!data?.identityGuildId || !data.tag || !data.badge) return null;
    return {
        identityGuildId: data.identityGuildId,
        tag: data.tag,
        badge: data.badge,
        identityEnabled: data.identityEnabled ?? true,
    };
}

function mergeCollectibles(existing: unknown, nameplate: Nameplate): Record<string, unknown> {
    if (existing && typeof existing === "object" && !Array.isArray(existing)) {
        try {
            return { ...(existing as Record<string, unknown>), nameplate };
        } catch {
            return { nameplate };
        }
    }
    return { nameplate };
}

function readTargetProperty(target: object, prop: string | symbol): unknown {
    const desc = Reflect.getOwnPropertyDescriptor(target, prop);
    if (desc) {
        if ("value" in desc) return desc.value;
        if (desc.get) return desc.get.call(target);
    }
    const value = Reflect.get(target, prop, target);
    if (typeof value === "function") {
        const own = Reflect.getOwnPropertyDescriptor(target, prop);
        if (!own || own.configurable) return value.bind(target);
    }
    return value;
}

function createOverlay<T extends object>(base: T, patch: Record<string, unknown>): T {
    if (Object.keys(patch).length === 0) return base;

    return new Proxy(base, {
        get(target, prop) {
            if (typeof prop === "string" && Object.prototype.hasOwnProperty.call(patch, prop)) {
                return patch[prop];
            }
            const desc = Reflect.getOwnPropertyDescriptor(target, prop);
            if (desc && !desc.configurable) {
                return desc.value ?? Reflect.get(target, prop, target);
            }
            return readTargetProperty(target, prop);
        },
        set(target, prop, value) {
            if (Object.prototype.hasOwnProperty.call(patch, prop)) {
                patch[prop as string] = value;
                return true;
            }
            return Reflect.set(target, prop, value, target);
        },
        has(target, prop) {
            return prop in patch || prop in target;
        },
        ownKeys(target) {
            return [...new Set([...Reflect.ownKeys(target), ...Reflect.ownKeys(patch)])];
        },
        getOwnPropertyDescriptor(target, prop) {
            if (Object.prototype.hasOwnProperty.call(patch, prop)) {
                return { configurable: true, enumerable: true, writable: true, value: patch[prop as string] };
            }
            return Reflect.getOwnPropertyDescriptor(target, prop);
        },
    }) as T;
}

function getBaseUser(user: User | null | undefined): User | null | undefined {
    if (!user || !profileOwnerId || String(user.id) !== profileOwnerId || !originalGetUser) return user;
    return originalGetUser(user.id) ?? user;
}

function mergeUser(user: User | null | undefined): User | null | undefined {
    if (!user) return user;

    const profile = getEffectiveProfile(user.id);
    if (!profile) return user;

    const changes: Record<string, unknown> = {};
    if (profile.globalName) changes.globalName = profile.globalName;
    if (profile.username) {
        changes.username = profile.username;
        changes.discriminator = "0";
    }

    const decoration = buildAvatarDecoration(profile.avatarDecoration);
    if (decoration) changes.avatarDecorationData = decoration;

    const styles = normalizeDisplayNameStyles(profile.displayNameStyles);
    if (styles) changes.displayNameStyles = styles;

    const guild = buildPrimaryGuild(profile.primaryGuild);
    if (guild) changes.primaryGuild = guild;

    const nameplate = buildNameplate(profile.nameplate);
    if (nameplate) changes.collectibles = mergeCollectibles(user.collectibles, nameplate);

    if (Object.keys(changes).length === 0) return user;
    return createOverlay(user, changes);
}

function mergeMember(member: ReturnType<typeof GuildMemberStore.getMember>): ReturnType<typeof GuildMemberStore.getMember> {
    if (!member) return member;

    const profile = getEffectiveProfile(String(member.userId));
    if (!profile) return member;

    const changes: Record<string, unknown> = {};
    if (profile.nick) changes.nick = profile.nick;

    const styles = normalizeDisplayNameStyles(profile.displayNameStyles);
    if (styles) changes.displayNameStyles = styles;

    const nameplate = buildNameplate(profile.nameplate);
    if (nameplate) changes.collectibles = mergeCollectibles(member.collectibles, nameplate);

    const decoration = buildAvatarDecoration(profile.avatarDecoration);
    if (decoration) changes.avatarDecorationData = decoration;

    if (Object.keys(changes).length === 0) return member;
    return createOverlay(member, changes);
}

function applyUserStorePatches() {
    if (userStorePatched) return;

    originalGetCurrentUser = UserStore.getCurrentUser.bind(UserStore);
    UserStore.getCurrentUser = () => mergeUser(originalGetCurrentUser!()) as User;

    originalGetUser = UserStore.getUser.bind(UserStore);
    UserStore.getUser = (id: string) => mergeUser(originalGetUser!(id)) as User;

    if (GuildMemberStore?.getMember) {
        originalGetMember = GuildMemberStore.getMember.bind(GuildMemberStore);
        GuildMemberStore.getMember = (guildId: string, userId: string) =>
            mergeMember(originalGetMember!(guildId, userId));
    }

    userStorePatched = true;
}

function removeUserStorePatches() {
    if (!userStorePatched) return;

    if (originalGetCurrentUser) {
        UserStore.getCurrentUser = originalGetCurrentUser;
        originalGetCurrentUser = null;
    }
    if (originalGetUser) {
        UserStore.getUser = originalGetUser;
        originalGetUser = null;
    }
    if (originalGetMember && GuildMemberStore) {
        GuildMemberStore.getMember = originalGetMember;
        originalGetMember = null;
    }

    userStorePatched = false;
}

async function loadPresets(userId: string): Promise<SavedPreset[]> {
    try {
        return (await DataStore.get(getPresetsStoreKey(userId))) ?? [];
    } catch {
        return [];
    }
}

async function savePresets(userId: string, presets: SavedPreset[]): Promise<void> {
    await DataStore.set(getPresetsStoreKey(userId), presets);
}

function applyMediaUrl(url: string, animated: boolean, size?: number): string {
    if (url.startsWith("data:")) return url;
    try {
        const parsed = new URL(url);
        const host = parsed.hostname.toLowerCase();
        const isDiscordCdn = host.endsWith("discordapp.com") || host.endsWith("discordapp.net");
        if (!isDiscordCdn) return url;

        if (size) parsed.searchParams.set("size", String(size));
        parsed.searchParams.set("animated", animated ? "true" : "false");
        if (!animated) parsed.pathname = parsed.pathname.replace(/\.gifv?$/i, ".png");
        return parsed.toString();
    } catch {
        return url;
    }
}

function getCustomAvatarUrl(userId: string | undefined | null, animated: boolean, size?: number): string | null {
    const profile = getEffectiveProfile(userId);
    if (!profile?.avatarUrl) return null;
    return applyMediaUrl(profile.avatarUrl, animated, size);
}

function bumpAvatarRev() {
    avatarOverrideRevision++;
}

function applyIconUtilsAvatarPatches() {
    if (iconUtilsAvatarPatched) return;
    if (!IconUtils?.getUserAvatarURL) return;

    const rawGetUser = originalGetUser ?? UserStore.getUser.bind(UserStore);

    originalIconUtilsGetUserAvatarURL = IconUtils.getUserAvatarURL.bind(IconUtils);
    IconUtils.getUserAvatarURL = (user: User, canAnimate?: boolean, size?: number, format?: string) => {
        const custom = getCustomAvatarUrl(user?.id, canAnimate ?? false, size);
        if (custom) return custom;
        const rawUser = rawGetUser(user?.id) ?? user;
        return originalIconUtilsGetUserAvatarURL!(rawUser, canAnimate, size, format);
    };

    if (IconUtils.getGuildMemberAvatarURLSimple) {
        originalIconUtilsGetGuildMemberAvatarURLSimple = IconUtils.getGuildMemberAvatarURLSimple.bind(IconUtils);
        IconUtils.getGuildMemberAvatarURLSimple = (config: {
            guildId: string;
            userId: string;
            avatar: string;
            canAnimate?: boolean;
            size?: number;
        }) => {
            const custom = getCustomAvatarUrl(config.userId, config.canAnimate ?? false, config.size);
            if (custom) return custom;
            return originalIconUtilsGetGuildMemberAvatarURLSimple!(config);
        };
    }

    if (IconUtils.getGuildMemberAvatarURL) {
        originalIconUtilsGetGuildMemberAvatarURL = IconUtils.getGuildMemberAvatarURL.bind(IconUtils);
        IconUtils.getGuildMemberAvatarURL = (member: Parameters<typeof IconUtils.getGuildMemberAvatarURL>[0], canAnimate?: string) => {
            const animated = canAnimate === "a" || canAnimate === "true" || canAnimate === "gif";
            const custom = getCustomAvatarUrl(member.userId, animated, undefined);
            if (custom) return custom;
            return originalIconUtilsGetGuildMemberAvatarURL!(member, canAnimate);
        };
    }

    if (IconUtils.getUserAvatarSource) {
        originalIconUtilsGetUserAvatarSource = IconUtils.getUserAvatarSource.bind(IconUtils);
        IconUtils.getUserAvatarSource = (user: User, canAnimate?: boolean, size?: number, format?: string) => {
            const custom = getCustomAvatarUrl(user?.id, canAnimate ?? false, size);
            if (custom) return { uri: custom };
            const rawUser = originalGetUser?.(user?.id) ?? user;
            return originalIconUtilsGetUserAvatarSource!(rawUser, canAnimate, size, format);
        };
    }

    if (IconUtils.getGuildMemberAvatarSource) {
        originalIconUtilsGetGuildMemberAvatarSource = IconUtils.getGuildMemberAvatarSource.bind(IconUtils);
        IconUtils.getGuildMemberAvatarSource = (config: {
            guildId: string;
            userId: string;
            avatar: string;
            canAnimate?: boolean;
            size?: number;
        }) => {
            const custom = getCustomAvatarUrl(config.userId, config.canAnimate ?? false, config.size);
            if (custom) return { uri: custom };
            return originalIconUtilsGetGuildMemberAvatarSource!(config);
        };
    }

    iconUtilsAvatarPatched = true;
}

function removeIconUtilsAvatarPatches() {
    if (!iconUtilsAvatarPatched) return;

    if (IconUtils) {
        if (originalIconUtilsGetUserAvatarURL) {
            IconUtils.getUserAvatarURL = originalIconUtilsGetUserAvatarURL;
            originalIconUtilsGetUserAvatarURL = null;
        }
        if (originalIconUtilsGetGuildMemberAvatarURLSimple) {
            IconUtils.getGuildMemberAvatarURLSimple = originalIconUtilsGetGuildMemberAvatarURLSimple;
            originalIconUtilsGetGuildMemberAvatarURLSimple = null;
        }
        if (originalIconUtilsGetGuildMemberAvatarURL) {
            IconUtils.getGuildMemberAvatarURL = originalIconUtilsGetGuildMemberAvatarURL;
            originalIconUtilsGetGuildMemberAvatarURL = null;
        }
        if (originalIconUtilsGetUserAvatarSource) {
            IconUtils.getUserAvatarSource = originalIconUtilsGetUserAvatarSource;
            originalIconUtilsGetUserAvatarSource = null;
        }
        if (originalIconUtilsGetGuildMemberAvatarSource) {
            IconUtils.getGuildMemberAvatarSource = originalIconUtilsGetGuildMemberAvatarSource;
            originalIconUtilsGetGuildMemberAvatarSource = null;
        }
    }

    iconUtilsAvatarPatched = false;
}

type UserClassLike = {
    prototype: {
        getAvatarURL: (...args: unknown[]) => string;
        getAvatarSource?: (guildId?: string | null) => { uri: string; };
        tag?: string;
    };
};

function getUserClass(): UserClassLike | null {
    try {
        const user = UserStore.getCurrentUser();
        if (!user) return null;
        const ctor = user.constructor as UserClassLike | undefined;
        const proto = ctor?.prototype;
        if (!proto || typeof proto !== "object" || Array.isArray(proto)) return null;
        if (typeof proto.getAvatarURL !== "function") return null;
        return ctor ?? null;
    } catch {
        return null;
    }
}

function applyUserTagPatch() {
    if (tagPatchedUserClass) return;

    try {
        const UserClass = getUserClass();
        const proto = UserClass?.prototype;
        if (!proto || typeof proto !== "object") return;

        const desc = Object.getOwnPropertyDescriptor(proto, "tag");
        if (!desc?.get) return;

        tagPatchedUserClass = UserClass;
        originalUserTagGetter = desc.get as (this: User) => string;

        Object.defineProperty(proto, "tag", {
            get(this: User) {
                const profile = getEffectiveProfile(this.id);
                if (profile?.username) return profile.username;
                return originalUserTagGetter!.call(this);
            },
            configurable: true,
            enumerable: desc.enumerable,
        });
    } catch (e) {
        console.error("[CustomProfiles] tag patch skipped", e);
    }
}

function removeUserTagPatch() {
    if (!tagPatchedUserClass || !originalUserTagGetter) return;

    Object.defineProperty(tagPatchedUserClass.prototype, "tag", {
        get: originalUserTagGetter,
        configurable: true,
    });

    tagPatchedUserClass = null;
    originalUserTagGetter = null;
}

function applyUserCreatedAtPatch() {
    if (createdAtPatchedUserClass) return;

    try {
        const UserClass = getUserClass();
        const proto = UserClass?.prototype;
        if (!proto || typeof proto !== "object") return;

        const desc = Object.getOwnPropertyDescriptor(proto, "createdAt");
        if (!desc?.get) return;

        createdAtPatchedUserClass = UserClass;
        originalUserCreatedAtGetter = desc.get as (this: User) => Date;

        Object.defineProperty(proto, "createdAt", {
            get(this: User) {
                const spoofed = getEffectiveProfile(this.id)?.accountDate;
                if (spoofed != null) return new Date(spoofed);
                return originalUserCreatedAtGetter!.call(this);
            },
            configurable: true,
            enumerable: desc.enumerable,
        });
    } catch (e) {
        console.error("[CustomProfiles] createdAt patch skipped", e);
    }
}

function removeUserCreatedAtPatch() {
    if (!createdAtPatchedUserClass || !originalUserCreatedAtGetter) return;

    Object.defineProperty(createdAtPatchedUserClass.prototype, "createdAt", {
        get: originalUserCreatedAtGetter,
        configurable: true,
    });

    createdAtPatchedUserClass = null;
    originalUserCreatedAtGetter = null;
}

function applyUsernameUtilsPatches() {
    if (usernameUtilsPatched) return;
    if (!UsernameUtils?.getGlobalName) return;

    try {
        originalGetGlobalName = UsernameUtils.getGlobalName.bind(UsernameUtils);
        UsernameUtils.getGlobalName = (user: User) => {
            const spoofed = getEffectiveProfile(user?.id)?.globalName;
            if (spoofed) return spoofed;
            return originalGetGlobalName!(user);
        };

        if (UsernameUtils.getName) {
            originalGetName = UsernameUtils.getName.bind(UsernameUtils);
            UsernameUtils.getName = (user: User) => {
                const profile = getEffectiveProfile(user?.id);
                if (profile?.globalName) return profile.globalName;
                if (profile?.username) return profile.username;
                return originalGetName!(user);
            };
        }

        if (UsernameUtils.getFormattedName) {
            originalGetFormattedName = UsernameUtils.getFormattedName.bind(UsernameUtils);
            UsernameUtils.getFormattedName = (user: User, useTagInsteadOfUsername?: boolean) => {
                const profile = getEffectiveProfile(user?.id);
                if (profile?.globalName) return profile.globalName;
                if (profile?.username && useTagInsteadOfUsername) return profile.username;
                return originalGetFormattedName!(user, useTagInsteadOfUsername);
            };
        }

        usernameUtilsPatched = true;
    } catch (e) {
        console.error("[CustomProfiles] UsernameUtils patch skipped", e);
    }
}

function removeUsernameUtilsPatches() {
    if (!usernameUtilsPatched) return;

    if (UsernameUtils) {
        if (originalGetGlobalName) UsernameUtils.getGlobalName = originalGetGlobalName;
        if (originalGetName) UsernameUtils.getName = originalGetName;
        if (originalGetFormattedName) UsernameUtils.getFormattedName = originalGetFormattedName;
    }

    originalGetGlobalName = null;
    originalGetName = null;
    originalGetFormattedName = null;
    usernameUtilsPatched = false;
}

function mergeDisplayProfile(profile: DisplayProfile | null, userId: string | undefined | null): DisplayProfile | null {
    if (!profile || !userId) return profile;

    const data = getEffectiveProfile(userId);
    if (!data) return profile;

    const changes: Record<string, unknown> = {};
    if (data.bio) changes.bio = data.bio;
    if (data.pronouns) changes.pronouns = data.pronouns;
    if (data.themeColors) changes.themeColors = data.themeColors;
    if (data.accentColor != null) changes.accentColor = data.accentColor;

    const effect = buildProfileEffect(data.profileEffect);
    if (effect) changes.profileEffect = effect;

    const decoration = buildAvatarDecoration(data.avatarDecoration);
    if (decoration) changes.avatarDecorationData = decoration;

    const nameplate = buildNameplate(data.nameplate);
    if (nameplate) {
        if (profile._userProfile && typeof profile._userProfile === "object") {
            changes._userProfile = {
                ...(profile._userProfile as Record<string, unknown>),
                collectibles: mergeCollectibles((profile._userProfile as Record<string, unknown>).collectibles, nameplate)
            };
        }
    }

    if (data.bannerUrl) {
        changes.getBannerURL = (options?: { canAnimate?: boolean; size?: number; }) =>
            applyMediaUrl(data.bannerUrl!, options?.canAnimate ?? true, options?.size);
        changes.getPreviewBanner = (_banner: string | null, canAnimate?: boolean, size?: number) =>
            applyMediaUrl(data.bannerUrl!, canAnimate ?? true, size);
    }

    if (data.badges.length) {
        changes.getBadges = () => mergeProfileBadges(userId, profile.getBadges(), data);
    }

    if (Object.keys(changes).length === 0) return profile;
    return createOverlay(profile, changes) as DisplayProfile;
}

function applyDisplayProfileUtilsPatches() {
    if (displayProfileUtilsPatched) return;
    if (!DisplayProfileUtils?.getDisplayProfile) return;

    try {
        originalGetDisplayProfile = DisplayProfileUtils.getDisplayProfile.bind(DisplayProfileUtils);
        DisplayProfileUtils.getDisplayProfile = (userId: string, guildId?: string, customStores?: unknown) =>
            mergeDisplayProfile(originalGetDisplayProfile!(userId, guildId, customStores), userId);

        if (DisplayProfileUtils.useDisplayProfile) {
            originalUseDisplayProfile = DisplayProfileUtils.useDisplayProfile.bind(DisplayProfileUtils);
            DisplayProfileUtils.useDisplayProfile = (userId: string, guildId?: string, customStores?: unknown) =>
                mergeDisplayProfile(originalUseDisplayProfile!(userId, guildId, customStores), userId);
        }

        displayProfileUtilsPatched = true;
    } catch (e) {
        console.error("[CustomProfiles] DisplayProfileUtils patch skipped", e);
    }
}

function removeDisplayProfileUtilsPatches() {
    if (!displayProfileUtilsPatched) return;

    if (DisplayProfileUtils) {
        if (originalGetDisplayProfile) DisplayProfileUtils.getDisplayProfile = originalGetDisplayProfile;
        if (originalUseDisplayProfile) DisplayProfileUtils.useDisplayProfile = originalUseDisplayProfile;
    }

    originalGetDisplayProfile = null;
    originalUseDisplayProfile = null;
    displayProfileUtilsPatched = false;
}

function applyUserAvatarMethodPatch() {
}

function removeUserAvatarMethodPatch() {
    if (!patchedUserClass) return;

    if (originalUserGetAvatarURL) {
        patchedUserClass.prototype.getAvatarURL = originalUserGetAvatarURL;
        originalUserGetAvatarURL = null;
    }
    if (originalUserGetAvatarSource) {
        patchedUserClass.prototype.getAvatarSource = originalUserGetAvatarSource;
        originalUserGetAvatarSource = null;
    }
    patchedUserClass = null;
}

function initRuntimePatches() {
    applyUserStorePatches();
    applyIconUtilsAvatarPatches();
    applyUserTagPatch();
    applyUserCreatedAtPatch();
    applyUsernameUtilsPatches();
    applyDisplayProfileUtilsPatches();
    applyUserAvatarMethodPatch();
}

function isNativeBadge(entry: BadgeEntry): boolean {
    return Boolean(entry.discordBadgeId && entry.discordIcon);
}

function findPresetForBadge(entry: BadgeEntry): PresetBadge | undefined {
    const presets = PRESETS.flatMap(cat => cat.badges);
    const exact = presets.find(p => p.name === entry.name) ?? presets.find(p => p.image === entry.image);
    if (exact) return exact;
    for (const cat of PRESETS) {
        const byId = entry.discordBadgeId
            ? cat.badges.find(p => p.discordBadgeId === entry.discordBadgeId)
            : undefined;
        if (byId) return byId;
        const byName = cat.badges.find(p => p.name === entry.name);
        if (byName) return byName;
    }
}

function migrateBadge(entry: BadgeEntry): BadgeEntry {
    entry = {
        ...entry,
        description: typeof entry.description === "string" ? entry.description : "",
        link: typeof entry.link === "string" ? entry.link : "",
        position: entry.position === "START" ? "START" : "END",
        sinceDate: typeof entry.sinceDate === "number" && Number.isFinite(entry.sinceDate) && Math.abs(entry.sinceDate) < 8.64e15 ? entry.sinceDate : null,
        largeImage: typeof entry.largeImage === "string" ? entry.largeImage : undefined,
        animatedImage: typeof entry.animatedImage === "string" ? entry.animatedImage : undefined,
        tooltipText: typeof entry.tooltipText === "string" ? entry.tooltipText : undefined,
        statValue: normalizeBadgeStatValue(entry, entry.statValue),
        statMonths: normalizeBadgeStatMonths(entry.statMonths),
        unlockedAt: typeof entry.unlockedAt === "number" && Number.isFinite(entry.unlockedAt) && Math.abs(entry.unlockedAt) < 8.64e15 ? entry.unlockedAt : undefined,
        rarity: [1, 2, 3, 5].includes(entry.rarity ?? 0) ? entry.rarity : undefined,
    };
    // Force remove discordBadgeId and discordIcon for lastmeadow and orbs badges
    if ((entry.badgeType as string) === "lastmeadow" || (entry.badgeType as string) === "orbs") {
        return {
            ...entry,
            discordBadgeId: undefined,
            discordIcon: undefined,
        };
    }

    const preset = findPresetForBadge(entry);
    if (!preset) return entry;

    const migrated: BadgeEntry = {
        ...entry,
        description: (entry.name === "Account Age: Bud" && entry.description === "Having a Discord account for 3 years")
            || (entry.name === "Account Age: Sapling" && entry.description === "Having a Discord account for 4 years") ? preset.description : entry.description,
        discordBadgeId: preset.discordBadgeId,
        discordIcon: preset.discordIcon,
        badgeType: preset.badgeType,
        image: preset.image,
        link: entry.link || preset.link || "",
        sinceDate: entry.sinceDate ?? ((preset.badgeType === "nitro" || preset.badgeType === "boost") ? Date.now() : null),
    };

    if (preset.badgeType === "lastmeadow" && migrated.level == null) {
        migrated.level = 1;
    }

    if (preset.badgeType === "orbs" && (!migrated.description || migrated.description === "Orbs Apprentice")) {
        migrated.description = preset.description;
    }

    return migrated;
}

function isBadgeEntry(value: unknown): value is BadgeEntry {
    if (!value || typeof value !== "object") return false;
    const entry = value as Partial<BadgeEntry>;
    return typeof entry.id === "string" && typeof entry.name === "string" && typeof entry.image === "string";
}

function normalizeProfileData(data: unknown): ProfileData {
    if (Array.isArray(data)) {
        return { ...DEFAULT_PROFILE, badges: data.filter(isBadgeEntry).map(migrateBadge) };
    }
    if (data && typeof data === "object" && "badges" in data) {
        const profile = data as Partial<ProfileData>;
        return {
            enabled: profile.enabled ?? true,
            badges: (Array.isArray(profile.badges) ? profile.badges : []).filter(isBadgeEntry).map(migrateBadge),
            badgeDisplayOrder: Array.isArray(profile.badgeDisplayOrder) ? profile.badgeDisplayOrder.filter(id => typeof id === "string") : [],
            hiddenBadgeIds: Array.isArray(profile.hiddenBadgeIds) ? profile.hiddenBadgeIds.filter(id => typeof id === "string") : [],
            visibleBadgeIds: Array.isArray(profile.visibleBadgeIds) ? profile.visibleBadgeIds.filter(id => typeof id === "string") : [],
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
            nick: profile.nick ?? null,
            avatarDecoration: profile.avatarDecoration ?? null,
            nameplate: profile.nameplate ?? null,
            profileEffect: profile.profileEffect ?? null,
            displayNameStyles: profile.displayNameStyles ?? null,
            primaryGuild: profile.primaryGuild ?? null,
            connectedAccounts: profile.connectedAccounts ?? [],
        };
    }
    return { ...DEFAULT_PROFILE };
}

async function loadProfileData(userId: string): Promise<ProfileData> {
    try {
        const stored = await DataStore.get(getStoreKey(userId));
        if (stored != null) return normalizeProfileData(stored);

        const legacy = await DataStore.get(getLegacyStoreKey(userId));
        if (legacy != null) {
            const profile = normalizeProfileData(legacy);
            await DataStore.set(getStoreKey(userId), profile);
            return profile;
        }
    } catch (e) {
        console.error("[CustomProfiles] load failed", e);
    }
    return { ...DEFAULT_PROFILE };
}

async function saveProfileData(userId: string, profile: ProfileData): Promise<void> {
    await DataStore.set(getStoreKey(userId), profile);
    await uploadProfile(userId, profile);
}

function timestampToDateInput(timestamp: number | null | undefined): string {
    if (timestamp == null) return "";
    const date = new Date(timestamp);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function dateInputToTimestamp(value: string): number | null {
    if (!value) return null;
    const parsed = new Date(`${value}T12:00:00`);
    return Number.isNaN(parsed.getTime()) ? null : parsed.getTime();
}

function getRealAccountTimestamp(userId: string): number | null {
    try {
        return Number((BigInt(userId) >> 22n) + 1420070400000n);
    } catch {
        return null;
    }
}

function applyAccountDatePatch() {
    if (originalExtractTimestamp) return;
    originalExtractTimestamp = SnowflakeUtils.extractTimestamp.bind(SnowflakeUtils);
    SnowflakeUtils.extractTimestamp = (id: string) => {
        const spoofed = getEffectiveProfile(id)?.accountDate;
        if (spoofed != null) return spoofed;
        return originalExtractTimestamp!(id);
    };
}

function removeAccountDatePatch() {
    if (!originalExtractTimestamp) return;
    SnowflakeUtils.extractTimestamp = originalExtractTimestamp;
    originalExtractTimestamp = null;
}

function invalidateProfileCaches() {
    cachedPremiumSince = null;
    cachedPremiumGuildSince = null;
    cachedPremiumSinceMs = -1;
    cachedPremiumGuildSinceMs = -1;
    mergedProfileCache.clear();
    mergedGuildProfileCache.clear();
}

function hasAnyAccountDateOverride(): boolean {
    if (profileOwnerId && isEnabled() && cachedProfile.accountDate != null) return true;
    for (const profile of remoteProfiles.values()) {
        if (profile.enabled !== false && profile.accountDate != null) return true;
    }
    return false;
}

function updateRuntimeHooks() {
    try {
        if (hasAnyAccountDateOverride()) applyAccountDatePatch();
        else removeAccountDatePatch();

        if (isEnabled()) syncPremiumOverride();
        else clearPremiumOverride();

        bumpAvatarRev();
    } catch (e) {
        console.error("[CustomProfiles] updateRuntimeHooks failed", e);
    }
}

function pickHighestTier(entries: BadgeEntry[], order: readonly string[]): BadgeEntry | undefined {
    for (const id of order) {
        const match = entries.find(e => e.discordBadgeId === id);
        if (match) return match;
    }
    return entries[0];
}

function getDisplayEntries(entries: BadgeEntry[]): BadgeEntry[] {
    const nitro = pickHighestTier(entries.filter(e => e.badgeType === "nitro"), NITRO_TIER_ORDER);
    const boost = pickHighestTier(entries.filter(e => e.badgeType === "boost"), BOOST_TIER_ORDER);
    const seen = new Set<string>();
    return entries.filter(entry => {
        if (!entry.image || (entry.badgeType === "nitro" && entry !== nitro) || (entry.badgeType === "boost" && entry !== boost)) return false;
        const key = entry.discordBadgeId || entry.image;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

const CUSTOM_BADGE_PREFIX = "customprofiles_";

function customBadgeId(userId: string, entry: BadgeEntry): string {
    return `${CUSTOM_BADGE_PREFIX}${userId}_${entry.id}`;
}

function isCustomBadgeId(id: unknown): id is string {
    return typeof id === "string" && id.startsWith(CUSTOM_BADGE_PREFIX);
}

function nativeBadgeFamily(id: string): string {
    if (id === "premium" || id.startsWith("premium_tenure")) return "1";
    if (id.startsWith("guild_booster")) return "12";
    if (id === "gifting" || id.startsWith("gifting_")) return "17";
    const families: Record<string, number> = {
        partner: 2, certified_moderator: 3, hypesquad: 4,
        hypesquad_house_1: 5, hypesquad_house_2: 6, hypesquad_house_3: 7,
        bug_hunter_level_1: 8, bug_hunter_level_2: 9, verified_developer: 10,
        early_supporter: 11, legacy_username: 13, quest_completed: 14,
        april_fools_2026: 15, orb_profile_badge: 16, account_age: 18,
        streaming: 19, game_time: 20, game_variety: 21, staff: 22,
        staff_hidden: 22, staff_personal: 22, orb_void: 23
    };
    return String(families[id] ?? id);
}

function entryBadgeFamily(entry: BadgeEntry): string | undefined {
    if (entry.discordBadgeId) return nativeBadgeFamily(entry.discordBadgeId);
    if (entry.name.startsWith("Account Age:")) return "18";
    if (entry.name.startsWith("Streaming:")) return "19";
    if (entry.name.startsWith("Game Time:")) return "20";
    if (entry.name.startsWith("Game Variety:")) return "21";
    if (entry.name === "Nitro (New Look)") return "1";
    if (entry.badgeType === "orbs") return "16";
}

function resolveNativeBadgeId(badgeId: unknown, userId?: string): number | undefined {
    if (!isCustomBadgeId(badgeId)) return;
    const id = userId ?? UserStore.getCurrentUser()?.id;
    const profile = getEffectiveProfile(id);
    if (!id || !profile) return;
    const entry = profile.badges.find(entry => customBadgeId(id, entry) === badgeId);
    const family = entry ? Number(entryBadgeFamily(entry)) : NaN;
    if (Number.isInteger(family) && family >= 1 && family <= 23) return family;
}

function orderProfileBadges<T>(badges: T[], profile: ProfileData, getId: (badge: T) => string): T[] {
    const order = new Map(profile.badgeDisplayOrder.map((id, index) => [id, index]));
    return [...badges].sort((a, b) => (order.get(getId(a)) ?? Infinity) - (order.get(getId(b)) ?? Infinity));
}

function mergeProfileBadges(userId: string, existing: UserProfile["badges"], profile = getEffectiveProfile(userId)) {
    if (!profile) return existing;
    const entries = getDisplayEntries(profile.badges);
    const replacedFamilies = new Set(entries.map(entryBadgeFamily).filter(Boolean));
    const preserved = existing.filter(b => !isCustomBadgeId(b.id) && !replacedFamilies.has(nativeBadgeFamily(b.id)));
    if (profile.visibleBadgeIds.some(id => !isCustomBadgeId(id))) {
        const directory = fluxStores.get("BadgeDirectoryStore") as (object & { getBadges(userId: string): LocalDirectoryBadge[]; }) | undefined;
        const legacyIds: Record<string, string> = {
            1: "premium", 2: "partner", 3: "certified_moderator", 4: "hypesquad",
            5: "hypesquad_house_1", 6: "hypesquad_house_2", 7: "hypesquad_house_3",
            8: "bug_hunter_level_1", 9: "bug_hunter_level_2", 10: "verified_developer",
            11: "early_supporter", 12: "guild_booster_lvl1", 13: "legacy_username",
            14: "quest_completed", 15: "april_fools_2026", 16: "orb_profile_badge",
            17: "gifting", 18: "account_age", 19: "streaming", 20: "game_time",
            21: "game_variety", 22: "staff", 23: "orb_void"
        };
        for (const badge of directory?.getBadges(userId) ?? []) {
            const id = String(badge.badge_id);
            if (!badge.owned || !profile.visibleBadgeIds.includes(id) || replacedFamilies.has(id) || preserved.some(b => nativeBadgeFamily(b.id) === id)) continue;
            const image = badge.simple_icon_raster_url ?? badge.simple_icon_url;
            if (typeof image !== "string" || !legacyIds[id]) continue;
            const restored = { id: legacyIds[id], description: badge.description || badge.name, icon: "", iconSrc: image };
            preserved.push(restored);
        }
    }
    const injected = entries.map(entry => ({
        ...toNativeBadge(entry, profile.legacyUsername),
        description: entry.tooltipText ?? formatBadgeStat(entry) ?? toNativeBadge(entry, profile.legacyUsername).description,
        id: customBadgeId(userId, entry),
        iconSrc: entry.image,
        name: entry.name,
    }));
    const starts = new Set(entries.filter(entry => entry.position === "START").map(entry => customBadgeId(userId, entry)));
    return orderProfileBadges([...injected.filter(b => starts.has(b.id)), ...preserved, ...injected.filter(b => !starts.has(b.id))], profile, b => nativeBadgeFamily(b.id))
        .filter(b => !profile.hiddenBadgeIds.includes(nativeBadgeFamily(b.id)));
}

interface LocalDirectoryBadge {
    badge_id: string | number;
    name: string;
    description: string;
    hidden?: boolean;
    tiers?: LocalDirectoryTier[];
    current_tier?: string | number | null;
    [key: string]: unknown;
}

interface LocalDirectoryTier {
    key: string | number;
    name?: string;
    simple_icon_url?: string;
    simple_icon_raster_url?: string;
    complex_icon_static_url?: string;
    complex_icon_animated_url?: string;
    [key: string]: unknown;
}

function badgeImageKey(image: unknown): string | undefined {
    if (typeof image !== "string" || !image) return;
    return image.split(/[?#]/)[0].split("/").pop();
}

function badgeLabelKey(label: string): string {
    return label.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function getBadgeStatConfig(entry: BadgeEntry) {
    switch (entryBadgeFamily(entry)) {
        case "18": return { label: "Account age (years)", unit: "years", noun: "year", suffix: "", step: entry.statMonths == null ? "any" : "1" };
        case "19": return { label: "Hours streamed", unit: "hours", noun: "hour", suffix: "streamed", step: "any" };
        case "20": return { label: "Hours played", unit: "hours", noun: "hour", suffix: "of games played", step: "any" };
        case "21": return { label: "Games played", unit: "games", noun: "game", suffix: "played", step: "1" };
    }
}

function normalizeBadgeStatValue(entry: BadgeEntry, value: unknown): number | undefined {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER) return;
    const normalized = value === 0 ? 0 : value;
    const unit = getBadgeStatConfig(entry)?.unit;
    return unit === "games" || (unit === "years" && normalizeBadgeStatMonths(entry.statMonths) != null) ? Math.floor(normalized) : normalized;
}

function normalizeBadgeStatMonths(value: unknown): number | undefined {
    if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 11) return;
    return value === 0 ? 0 : value;
}

function formatBadgeStat(entry: BadgeEntry): string | undefined {
    const config = getBadgeStatConfig(entry);
    const months = config?.unit === "years" ? normalizeBadgeStatMonths(entry.statMonths) : undefined;
    const value = normalizeBadgeStatValue(entry, entry.statValue) ?? (months != null ? 0 : undefined);
    if (!config || value == null) return;
    const label = `${value.toLocaleString("en-US", { maximumFractionDigits: 20 })} ${config.noun}${value === 1 ? "" : "s"} ${config.suffix}`.trim();
    return months == null ? label : `${label}, ${months} month${months === 1 ? "" : "s"}`;
}

interface LocalBadgeStat {
    unit?: string;
    value?: number;
    current?: number;
    [key: string]: unknown;
}

function toDirectoryBadge(userId: string, entry: BadgeEntry, profile: ProfileData, native?: LocalDirectoryBadge): LocalDirectoryBadge {
    const modern = /^(Account Age|Streaming|Game Time|Game Variety):\s*(.+)$/.exec(entry.name);
    const tierName = modern?.[2];
    const imageKey = badgeImageKey(entry.image);
    const matchesImage = (image: unknown) => imageKey != null && badgeImageKey(image) === imageKey;
    const nativeTiers = Array.isArray(native?.tiers) ? native.tiers : [];
    const tier = nativeTiers.find(t => matchesImage(t.simple_icon_url) || matchesImage(t.simple_icon_raster_url))
        ?? nativeTiers.find(t => badgeLabelKey(t.name ?? String(t.key)) === badgeLabelKey(tierName ?? entry.name))
        ?? (matchesImage(native?.simple_icon_url) || matchesImage(native?.simple_icon_raster_url)
            ? nativeTiers.find(t => t.key === native?.current_tier) : undefined);
    const sameTier = tier != null && tier.key === native?.current_tier;
    const sameImage = matchesImage(native?.simple_icon_url) || matchesImage(native?.simple_icon_raster_url);
    const useNativeArtwork = sameTier || sameImage || (!modern && !nativeTiers.length);
    const fallbackTier: LocalDirectoryTier | undefined = tierName ? {
        key: badgeLabelKey(tierName), name: tierName, owned: true,
        simple_icon_url: entry.image, complex_icon_static_url: entry.image,
        milestone_text: entry.description,
    } : undefined;
    const selectedTier = tier ?? fallbackTier;
    const preset = modern ? findPresetForBadge(entry) : undefined;
    const description = modern && preset?.description === entry.description && typeof native?.description === "string"
        ? native.description : toNativeBadge(entry, profile.legacyUsername).description;
    const amount = /[\d,]+/.exec(entry.description)?.[0];
    const activityLabel = modern?.[1] === "Game Variety" && amount ? `${amount} games played`
        : (modern?.[1] === "Game Time" || modern?.[1] === "Streaming") && amount ? `${amount} hours`
            : description;
    const statLabel = formatBadgeStat(entry);
    const infoLabel = entry.tooltipText ?? statLabel ?? (useNativeArtwork && typeof native?.info_label === "string" ? native.info_label : activityLabel);
    let stats = sameTier ? native?.stats as LocalBadgeStat[] | undefined : undefined;
    let progress = sameTier ? native?.progress as LocalBadgeStat[] | undefined : undefined;
    const statConfig = getBadgeStatConfig(entry);
    const statMonths = statConfig?.unit === "years" ? normalizeBadgeStatMonths(entry.statMonths) : undefined;
    const statValue = normalizeBadgeStatValue(entry, entry.statValue) ?? (statMonths != null ? 0 : undefined);
    if (statConfig && statValue != null) {
        stats = Array.isArray(stats) ? stats.map(stat => stat.unit === statConfig.unit ? { ...stat, value: statValue } : stat) : [];
        if (!stats.some(stat => stat.unit === statConfig.unit)) stats.push({ unit: statConfig.unit, value: statValue });
        if (Array.isArray(progress)) progress = progress.map(stat => stat.unit === statConfig.unit ? { ...stat, current: statValue } : stat);
        if (statMonths != null) {
            stats = stats.map(stat => stat.unit === "months" ? { ...stat, value: statMonths } : stat);
            if (!stats.some(stat => stat.unit === "months")) stats.push({ unit: "months", value: statMonths });
            if (Array.isArray(progress)) progress = progress.map(stat => stat.unit === "months" ? { ...stat, current: statMonths } : stat);
        }
    }
    const complexImage = entry.largeImage || tier?.complex_icon_static_url
        || (useNativeArtwork && typeof native?.complex_icon_static_url === "string" ? native.complex_icon_static_url : undefined)
        || entry.image;
    const animatedImage = entry.animatedImage || (!entry.largeImage ? tier?.complex_icon_animated_url
        || (useNativeArtwork && typeof native?.complex_icon_animated_url === "string" ? native.complex_icon_animated_url : undefined) : undefined);
    const selectedTierOverrides = {
        complex_icon_static_url: complexImage, complex_icon_animated_url: animatedImage,
        ...(entry.rarity != null ? { rarity: entry.rarity } : {})
    };
    const obtainedAt = entry.unlockedAt != null ? new Date(entry.unlockedAt).toISOString()
        : sameTier && typeof native?.obtained_at === "string" ? native.obtained_at
            : entry.sinceDate != null ? new Date(entry.sinceDate).toISOString() : undefined;
    const tierDates = native?.tier_obtained_at && typeof native.tier_obtained_at === "object" ? native.tier_obtained_at : {};
    return {
        ...native,
        badge_id: customBadgeId(userId, entry),
        native_badge_id: Number(entryBadgeFamily(entry)) || undefined,
        custom_profiles_user_id: userId,
        name: modern ? (native?.name ?? modern[1]) : entry.name,
        description,
        info_label: infoLabel,
        rarity: entry.rarity ?? tier?.rarity ?? native?.rarity ?? 1,
        simple_icon_url: entry.image,
        simple_icon_raster_url: entry.image,
        complex_icon_static_url: complexImage,
        complex_icon_animated_url: animatedImage,
        owned: true, hidden: false, is_earnable: false, has_updates: false,
        previous_acked_tier: null,
        obtained_at: obtainedAt,
        tier_obtained_at: entry.unlockedAt != null && selectedTier ? { ...tierDates, [selectedTier.key]: obtainedAt } : native?.tier_obtained_at,
        tiers: tier ? nativeTiers.map((value, index) => ({
            ...value, owned: index <= nativeTiers.indexOf(tier),
            ...(value.key === tier.key ? selectedTierOverrides : {})
        })) : selectedTier ? [ { ...selectedTier, owned: true, ...selectedTierOverrides } ] : [],
        current_tier: selectedTier?.key ?? null, next_tier: tier ? nativeTiers[nativeTiers.indexOf(tier) + 1]?.key ?? null : null,
        requirements: native?.requirements ?? [],
        stats,
        progress,
    };
}

function mergeDirectoryBadges(userId: string | undefined, existing: LocalDirectoryBadge[]): LocalDirectoryBadge[] {
    const id = userId ?? UserStore.getCurrentUser()?.id;
    const profile = getEffectiveProfile(id);
    if (!id || !profile) return existing;
    const entries = getDisplayEntries(profile.badges);
    const families = new Set(entries.map(entryBadgeFamily).filter(Boolean));
    const preserved = existing.filter(b => !isCustomBadgeId(b.badge_id) && !families.has(String(b.badge_id)));
    const injected = entries.map(entry => toDirectoryBadge(id, entry, profile,
        existing.find(b => String(b.badge_id) === entryBadgeFamily(entry))
        ?? existing.find(b => b.badge_id === customBadgeId(id, entry))));
    const starts = new Set(entries.filter(entry => entry.position === "START").map(entry => customBadgeId(id, entry)));
    return orderProfileBadges([...injected.filter(b => starts.has(String(b.badge_id))), ...preserved, ...injected.filter(b => !starts.has(String(b.badge_id)))], profile, b => String(b.badge_id))
        .map(b => profile.hiddenBadgeIds.includes(String(b.badge_id)) ? { ...b, hidden: true }
            : profile.visibleBadgeIds.includes(String(b.badge_id)) ? { ...b, hidden: false } : b);
}

function getDirectoryBadge(badgeId: unknown, userId?: string): LocalDirectoryBadge | undefined {
    if (!isCustomBadgeId(badgeId)) return;
    const directory = fluxStores.get("BadgeDirectoryStore") as (object & { getBadges(userId?: string): LocalDirectoryBadge[]; }) | undefined;
    return mergeDirectoryBadges(userId, directory?.getBadges(userId) ?? []).find(b => b.badge_id === badgeId);
}

function getComparisonBadgeId(badge: LocalDirectoryBadge, viewerId?: string): string | number {
    const family = badge.native_badge_id;
    if (isCustomBadgeId(badge.badge_id) && typeof badge.custom_profiles_user_id === "string"
        && viewerId && viewerId !== badge.custom_profiles_user_id
        && typeof family === "number" && Number.isInteger(family) && family >= 1 && family <= 23) return family;
    return badge.badge_id;
}

function getComparisonLabel(badge: LocalDirectoryBadge): string | undefined {
    if (!isCustomBadgeId(badge.badge_id)) return;
    const family = badge.native_badge_id;
    if (family === 18) return typeof badge.info_label === "string" ? badge.info_label : undefined;
    const unit = family === 21 ? "games" : family === 19 || family === 20 ? "hours" : undefined;
    if (!unit || !Array.isArray(badge.stats)) return;
    const value = (badge.stats as LocalBadgeStat[]).find(stat => stat.unit === unit)?.value;
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER) return;
    return `${value.toLocaleString("en-US", { maximumFractionDigits: 20 })} ${value === 1 ? unit.slice(0, -1) : unit}`;
}

function emitProfileChanges() {
    for (const name of ["BadgeDirectoryStore", "UserProfileStore", "UserStore"]) fluxStores.get(name)?.emitChange();
}

let pendingProfileSave = Promise.resolve();

function commitProfile(userId: string, profile: ProfileData): Promise<void> {
    if (userId !== UserStore.getCurrentUser()?.id) return Promise.resolve();
    cachedProfile = normalizeProfileData(profile);
    profileOwnerId = userId;
    invalidateProfileCaches();
    updateRuntimeHooks();
    emitProfileChanges();
    const snapshot = cachedProfile;
    pendingProfileSave = pendingProfileSave.catch(e => console.error("[CustomProfiles] save failed", e))
        .then(() => saveProfileData(userId, snapshot));
    return pendingProfileSave;
}

function saveBadgeOrder(order: unknown): boolean {
    if (!profileOwnerId || profileOwnerId !== UserStore.getCurrentUser()?.id || !isEnabled() || !getDisplayEntries(cachedProfile.badges).length || !Array.isArray(order)) return false;
    const badgeDisplayOrder = [...new Set(order.filter(id => typeof id === "string" || typeof id === "number").map(String))];
    void commitProfile(profileOwnerId, { ...cachedProfile, badgeDisplayOrder }).catch(e => console.error("[CustomProfiles] save failed", e));
    return true;
}

function saveBadgeVisibility(options: { badgeId?: string | number; hidden?: boolean; }): boolean {
    if (!profileOwnerId || profileOwnerId !== UserStore.getCurrentUser()?.id || !isEnabled() || !getDisplayEntries(cachedProfile.badges).length || options?.badgeId == null || typeof options.hidden !== "boolean") return false;
    const id = String(options.badgeId);
    const hiddenBadgeIds = cachedProfile.hiddenBadgeIds.filter(hidden => hidden !== id);
    const visibleBadgeIds = cachedProfile.visibleBadgeIds.filter(visible => visible !== id);
    if (options.hidden) hiddenBadgeIds.push(id);
    else visibleBadgeIds.push(id);
    void commitProfile(profileOwnerId, { ...cachedProfile, hiddenBadgeIds, visibleBadgeIds }).catch(e => console.error("[CustomProfiles] save failed", e));
    return true;
}

function sanitizeBadgeChanges(event: Record<string, unknown>): Record<string, unknown> {
    const next = { ...event };
    for (const key of ["pendingBadgeDisplayOrder", "pendingBadgeHiddenBadges"]) {
        const value = next[key];
        if (Array.isArray(value) && value.some(isCustomBadgeId)) {
            const native = value.filter(id => !isCustomBadgeId(id));
            next[key] = native.length ? native : undefined;
        }
    }
    return next;
}

function formatSinceDate(timestamp: number | null | undefined): string {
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

function toNativeBadge(entry: BadgeEntry, legacyUsername: string | null) {
    let description = entry.badgeType === "nitro" || entry.badgeType === "boost"
        ? getSinceDescription(entry)
        : (entry.description || entry.name);

    if (entry.discordBadgeId === "legacy_username" && legacyUsername) {
        description = `Originally known as ${legacyUsername}`;
    }
    if (entry.badgeType === "lastmeadow") description = `Level ${entry.level ?? 1} Reached`;
    if (entry.appName) description = description.replace("App Name", entry.appName);

    return {
        id: entry.discordBadgeId ?? entry.id,
        description,
        icon: entry.discordIcon ?? "",
        link: entry.badgeType === "nitro" || entry.badgeType === "boost"
            ? undefined
            : (entry.link || undefined),
    };
}

function hasSpoofedNitro(): boolean {
    return getDisplayEntries(cachedProfile.badges).some(e => e.badgeType === "nitro" || e.name === "Nitro (New Look)");
}

function syncPremiumOverride() {
    const state = OverridePremiumTypeStore?.getState?.();
    if (!state) return;

    const shouldOverride = hasSpoofedNitro() && state.premiumTypeActual !== 2;

    if (shouldOverride) {
        if (state.premiumTypeOverride !== 2) {
            state.premiumTypeOverride = 2;
            appliedPremiumOverride = true;
        }
    } else if (appliedPremiumOverride && !isPluginEnabled("NoNitroUpsell")) {
        state.premiumTypeOverride = undefined;
        appliedPremiumOverride = false;
    }
}

function clearPremiumOverride() {
    if (!appliedPremiumOverride || isPluginEnabled("NoNitroUpsell")) return;

    const state = OverridePremiumTypeStore?.getState?.();
    if (state) state.premiumTypeOverride = undefined;
    appliedPremiumOverride = false;
}

function colorToHex(color: number): string {
    return `#${color.toString(16).padStart(6, "0")}`;
}

function getPremiumSinceDate(ms: number): Date {
    if (cachedPremiumSinceMs === ms && cachedPremiumSince) return cachedPremiumSince;
    cachedPremiumSinceMs = ms;
    cachedPremiumSince = new Date(ms);
    return cachedPremiumSince;
}

function getPremiumGuildSinceDate(ms: number): Date {
    if (cachedPremiumGuildSinceMs === ms && cachedPremiumGuildSince) return cachedPremiumGuildSince;
    cachedPremiumGuildSinceMs = ms;
    cachedPremiumGuildSince = new Date(ms);
    return cachedPremiumGuildSince;
}

function profileBadgesMatch(
    existing: UserProfile["badges"] | undefined,
    next: NonNullable<UserProfile["badges"]>,
): boolean {
    if (!existing || existing.length !== next.length) return false;
    return existing.every((badge, i) =>
        badge.id === next[i].id
        && badge.description === next[i].description
        && badge.icon === next[i].icon
        && (badge as { iconSrc?: string; }).iconSrc === (next[i] as { iconSrc?: string; }).iconSrc
        && badge.link === next[i].link
    );
}

function applyProfileOverrides(user: UserProfile, profile: ProfileData): UserProfile {
    const displayEntries = getDisplayEntries(profile.badges);
    const changes: Partial<UserProfile> = {};

    if (displayEntries.length > 0) {
        const nextBadges = mergeProfileBadges(user.userId, user.badges ?? [], profile);
        if (!profileBadgesMatch(user.badges, nextBadges)) {
            changes.badges = nextBadges;
        }
        const nitroEntry = displayEntries.find(e => e.badgeType === "nitro");
        if (nitroEntry) {
            const sinceMs = nitroEntry.sinceDate ?? Date.now();
            if (user.premiumType !== 2) changes.premiumType = 2;
            if (user.premiumSince?.getTime() !== sinceMs) {
                changes.premiumSince = getPremiumSinceDate(sinceMs);
            }
        }

        const boostEntry = displayEntries.find(e => e.badgeType === "boost");
        if (boostEntry) {
            const sinceMs = boostEntry.sinceDate ?? Date.now();
            if (user.premiumGuildSince?.getTime() !== sinceMs) {
                changes.premiumGuildSince = getPremiumGuildSinceDate(sinceMs);
            }
        }
    }

    if (profile.themeColors) {
        if (user.premiumType !== 2) changes.premiumType = 2;
        const [a, b] = profile.themeColors;
        const [ua, ub] = user.themeColors ?? [];
        if (ua !== a || ub !== b) changes.themeColors = profile.themeColors;
    } else if (profile.accentColor != null) {
        if (user.premiumType !== 2) changes.premiumType = 2;
        if (user.accentColor !== profile.accentColor) {
            changes.accentColor = profile.accentColor;
        }
    }

    if (profile.bio && user.bio !== profile.bio) changes.bio = profile.bio;
    if (profile.pronouns && user.pronouns !== profile.pronouns) {
        changes.pronouns = profile.pronouns;
    }
    if (profile.legacyUsername && user.legacyUsername !== profile.legacyUsername) {
        changes.legacyUsername = profile.legacyUsername;
    }

    const effect = buildProfileEffect(profile.profileEffect);
    if (effect && user.profileEffect?.skuId !== effect.skuId) {
        changes.profileEffect = effect;
    }

    if (profile.connectedAccounts.length > 0) {
        const connectedAccounts = profile.connectedAccounts.map(acc => ({
            type: acc.type,
            name: acc.name,
            verified: acc.verified,
            id: acc.id,
        }));
        changes.connectedAccounts = connectedAccounts as unknown as UserProfile["connectedAccounts"];
    }

    if (Object.keys(changes).length === 0) return user;
    return createOverlay(user, changes as Record<string, unknown>);
}

function profileHook(user: UserProfile) {
    const userId = user?.userId ? String(user.userId) : null;
    const profile = getEffectiveProfile(userId);
    if (!profile) return user;

    const cacheKey = userId!;
    const cached = mergedProfileCache.get(cacheKey);
    if (cached?.input === user) return cached.merged;

    const merged = applyProfileOverrides(user, profile);
    mergedProfileCache.set(cacheKey, { input: user, merged });
    return merged;
}

function guildProfileHook(profile: UserProfile) {
    return profileHook(profile);
}

function getOwnAvatarDecoration(user?: User | null) {
    if (!user) return null;
    return buildAvatarDecoration(getEffectiveProfile(user.id)?.avatarDecoration ?? null);
}

async function loadProfile() {
    const currentUser = UserStore.getCurrentUser();
    if (!currentUser?.id) return;

    const userId = String(currentUser.id);
    const profile = await loadProfileData(userId);
    if (UserStore.getCurrentUser()?.id !== userId) return;
    profileOwnerId = userId;
    cachedProfile = profile;
    invalidateProfileCaches();
    updateRuntimeHooks();
    emitProfileChanges();
    await fetchRemoteProfiles();
    if (getSyncApiBase()) await uploadProfile(profileOwnerId, cachedProfile);
}

function presetToEntry(preset: PresetBadge): BadgeEntry {
    const sinceDate = preset.badgeType === "nitro" || preset.badgeType === "boost"
        ? Date.now()
        : null;

    // Remove discordBadgeId and discordIcon for lastmeadow and orbs badges
    const discordBadgeId = (preset.badgeType === "lastmeadow" || preset.badgeType === "orbs")
        ? undefined
        : preset.discordBadgeId;
    const discordIcon = (preset.badgeType === "lastmeadow" || preset.badgeType === "orbs")
        ? undefined
        : preset.discordIcon;

    return {
        id: Math.random().toString(36).slice(2),
        name: preset.name,
        description: preset.description,
        image: preset.image,
        link: preset.link ?? "",
        position: "END",
        discordBadgeId,
        discordIcon,
        badgeType: preset.badgeType,
        sinceDate,
        level: preset.badgeType === "lastmeadow" ? 1 : null,
    };
}

function ProfileEditor() {
    const [profile, setProfile] = React.useState<ProfileData>({ ...DEFAULT_PROFILE });
    const [openCategory, setOpenCategory] = React.useState<string | null>(null);
    const [presets, setPresets] = React.useState<SavedPreset[]>([]);
    const [presetName, setPresetName] = React.useState("");
    const [importJson, setImportJson] = React.useState("");
    const [badgeSearch, setBadgeSearch] = React.useState("");

    React.useEffect(() => {
        const currentUser = UserStore.getCurrentUser();
        if (!currentUser) return;
        loadProfileData(currentUser.id).then(setProfile);
        loadPresets(currentUser.id).then(setPresets);
        const store = fluxStores.get("UserProfileStore");
        const onChange = () => {
            if (profileOwnerId === currentUser.id) setProfile(cachedProfile);
        };
        store?.addChangeListener(onChange);
        return () => store?.removeChangeListener(onChange);
    }, []);

    const save = async (updated: ProfileData) => {
        const currentUser = UserStore.getCurrentUser();
        if (!currentUser) return;

        setProfile(updated);
        try {
            await commitProfile(currentUser.id, updated);
        } catch (e) {
            console.error("[CustomProfiles] save failed", e);
        }
    };

    const updateBadge = (id: string, field: keyof BadgeEntry, value: string | number | undefined) =>
        save({ ...profile, badges: profile.badges.map(b => b.id === id ? { ...b, [field]: value } : b) });

    const updateBadgeStat = (entry: BadgeEntry, value: number) =>
        save({ ...profile, badges: profile.badges.map(b => b.id === entry.id
            ? { ...b, statValue: normalizeBadgeStatValue(b, value), tooltipText: undefined } : b) });

    const updateBadgeMonths = (entry: BadgeEntry, value: number) =>
        save({ ...profile, badges: profile.badges.map(b => b.id === entry.id
            ? { ...b, statMonths: normalizeBadgeStatMonths(value), tooltipText: undefined } : b) });

    const updateBadgeSinceDate = (id: string, value: string) =>
        save({
            ...profile,
            badges: profile.badges.map(b => b.id === id ? { ...b, sinceDate: dateInputToTimestamp(value) } : b)
        });

    const updateBadgeLevel = (id: string, value: number) =>
        save({
            ...profile,
            badges: profile.badges.map(b => b.id === id ? { ...b, level: value } : b)
        });

    const updateBadgeAppName = (id: string, value: string) =>
        save({
            ...profile,
            badges: profile.badges.map(b => b.id === id ? { ...b, appName: trimOrNull(value) } : b)
        });

    const removeBadge = (id: string) =>
        save({ ...profile, badges: profile.badges.filter(b => b.id !== id) });

    const moveBadge = (entry: BadgeEntry, offset: number) => {
        const userId = UserStore.getCurrentUser()?.id;
        if (!userId) return;
        const badges = orderProfileBadges(getDisplayEntries(profile.badges), profile, b => customBadgeId(userId, b));
        const index = badges.findIndex(b => b.id === entry.id);
        const target = index + offset;
        if (index < 0 || target < 0 || target >= badges.length) return;
        [badges[index], badges[target]] = [badges[target], badges[index]];
        save({ ...profile, badgeDisplayOrder: badges.map(b => customBadgeId(userId, b)) });
    };

    const addBadge = () => save({
        ...profile,
        badges: [...profile.badges, {
            id: Math.random().toString(36).slice(2),
            name: "Badge",
            description: "",
            image: "",
            link: "",
            position: "END"
        }]
    });

    const addConnectedAccount = () => save({
        ...profile,
        connectedAccounts: [...profile.connectedAccounts, {
            id: Math.random().toString(36).slice(2),
            type: "tiktok",
            name: "",
            verified: false
        }]
    });

    const updateConnectedAccount = (id: string, field: keyof ConnectedAccount, value: string | boolean) =>
        save({ ...profile, connectedAccounts: profile.connectedAccounts.map(c => c.id === id ? { ...c, [field]: value } : c) });

    const removeConnectedAccount = (id: string) =>
        save({ ...profile, connectedAccounts: profile.connectedAccounts.filter(c => c.id !== id) });

    const addPreset = (preset: PresetBadge) => {
        const existing = profile.badges.find(entry => entry.name === preset.name || entry.image === preset.image);
        if (existing) return;
        save({ ...profile, badges: [...profile.badges, presetToEntry(preset)] });
    };

    const saveNamedPreset = async () => {
        const currentUser = UserStore.getCurrentUser();
        const name = trimOrNull(presetName);
        if (!currentUser || !name) return;

        const updated = [
            { name, profile, savedAt: Date.now() },
            ...presets.filter(p => p.name !== name),
        ];
        setPresets(updated);
        setPresetName("");
        await savePresets(currentUser.id, updated);
    };

    const loadNamedPreset = (preset: SavedPreset) => save(preset.profile);

    const deleteNamedPreset = async (name: string) => {
        const currentUser = UserStore.getCurrentUser();
        if (!currentUser) return;
        const updated = presets.filter(p => p.name !== name);
        setPresets(updated);
        await savePresets(currentUser.id, updated);
    };

    const exportProfile = () => {
        copyWithToast(JSON.stringify(profile, null, 2), "Copied");
    };

    const importProfile = async () => {
        try {
            const parsed = normalizeProfileData(JSON.parse(importJson));
            await save(parsed);
            setImportJson("");
        } catch {
            console.error("[CustomProfiles] bad import json");
        }
    };

    const loadFromStorage = async () => {
        const currentUser = UserStore.getCurrentUser();
        if (!currentUser) return;
        try {
            const loaded = await loadProfileData(currentUser.id);
            await save(loaded);
        } catch (e) {
            console.error("[CustomProfiles] load from storage failed", e);
        }
    };

    const realAccountDate = React.useMemo(() => {
        const currentUser = UserStore.getCurrentUser();
        if (!currentUser?.id) return null;
        return getRealAccountTimestamp(String(currentUser.id));
    }, []);

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <Button onClick={() => window.open("https://github.com/ManyPlugins/CustomProfiles/", "_blank")}>
                View on GitHub
            </Button>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "16px" }}>
                <div style={{ background: "var(--background-secondary)", borderRadius: "8px", padding: "12px" }}>
                    <Heading tag="h5" style={{ marginBottom: "8px" }}>Basic Info</Heading>
                    <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", marginBottom: "12px" }}>
                        <input
                            type="checkbox"
                            checked={profile.enabled}
                            onChange={e => save({ ...profile, enabled: e.target.checked })}
                        />
                        <Text style={{ margin: 0 }}>Enabled</Text>
                    </label>

                    <Text>Display Name</Text>
                    <input
                        style={inputStyle}
                        value={profile.globalName ?? ""}
                        placeholder="global name"
                        onChange={e => save({ ...profile, globalName: valueOrNull(e.target.value) })}
                    />

                    <Text>Username</Text>
                    <input
                        style={inputStyle}
                        value={profile.username ?? ""}
                        placeholder="iyz"
                        onChange={e => save({ ...profile, username: valueOrNull(e.target.value)?.replace(/^@/, "") ?? null })}
                    />

                    <Text>Server Nickname</Text>
                    <input
                        style={inputStyle}
                        value={profile.nick ?? ""}
                        placeholder="guild nick"
                        onChange={e => save({ ...profile, nick: valueOrNull(e.target.value) })}
                    />

                    <Text>Bio</Text>
                    <textarea
                        style={textareaStyle}
                        value={profile.bio ?? ""}
                        placeholder="bio"
                        onChange={e => save({ ...profile, bio: valueOrNull(e.target.value) })}
                    />

                    <Text>Pronouns</Text>
                    <input
                        style={inputStyle}
                        value={profile.pronouns ?? ""}
                        placeholder="they/them"
                        onChange={e => save({ ...profile, pronouns: trimOrNull(e.target.value) })}
                    />
                </div>

                <div style={{ background: "var(--background-secondary)", borderRadius: "8px", padding: "12px" }}>
                    <Heading tag="h5" style={{ marginBottom: "8px" }}>Banner & Avatar</Heading>

                    <Text>Banner URL</Text>
                    <input
                        style={inputStyle}
                        value={profile.bannerUrl ?? ""}
                        placeholder="https://..."
                        onChange={e => save({ ...profile, bannerUrl: trimOrNull(e.target.value) })}
                    />

                    <Text>Avatar URL</Text>
                    <input
                        style={inputStyle}
                        value={profile.avatarUrl ?? ""}
                        placeholder="https://..."
                        onChange={e => save({ ...profile, avatarUrl: trimOrNull(e.target.value) })}
                    />

                    <Heading tag="h5" style={{ marginBottom: "8px", marginTop: "16px" }}>Avatar Decoration</Heading>
                    <Text>Asset</Text>
                    <input
                        style={inputStyle}
                        value={profile.avatarDecoration?.asset ?? ""}
                        placeholder="hash"
                        onChange={e => save({
                            ...profile,
                            avatarDecoration: {
                                asset: e.target.value,
                                skuId: profile.avatarDecoration?.skuId ?? "",
                            },
                        })}
                    />
                    <Text>Sku ID</Text>
                    <input
                        style={inputStyle}
                        value={profile.avatarDecoration?.skuId ?? ""}
                        placeholder="sku id"
                        onChange={e => {
                            const asset = profile.avatarDecoration?.asset ?? "";
                            const skuId = trimOrNull(e.target.value);
                            save({
                                ...profile,
                                avatarDecoration: trimOrNull(asset) && skuId ? { asset: asset.trim(), skuId } : null,
                            });
                        }}
                    />
                    <Button
                        size="small"
                        variant="dangerPrimary"
                        disabled={!profile.avatarDecoration}
                        onClick={() => save({ ...profile, avatarDecoration: null })}
                    >
                        Clear
                    </Button>
                </div>

                <div style={{ background: "var(--background-secondary)", borderRadius: "8px", padding: "12px" }}>
                    <Heading tag="h5" style={{ marginBottom: "8px" }}>Profile Effects</Heading>

                    <Heading tag="h6" style={{ marginBottom: "8px" }}>Nameplate</Heading>
                    <Text>Asset</Text>
                    <input
                        style={inputStyle}
                        value={profile.nameplate?.asset ?? ""}
                        onChange={e => save({
                            ...profile,
                            nameplate: {
                                asset: e.target.value,
                                skuId: profile.nameplate?.skuId ?? "",
                                label: profile.nameplate?.label,
                                palette: profile.nameplate?.palette,
                            },
                        })}
                    />
                    <Text>Sku ID</Text>
                    <input
                        style={inputStyle}
                        value={profile.nameplate?.skuId ?? ""}
                        onChange={e => save({
                            ...profile,
                            nameplate: profile.nameplate?.asset && trimOrNull(e.target.value)
                                ? { ...profile.nameplate, asset: profile.nameplate.asset, skuId: e.target.value.trim() }
                                : null,
                        })}
                    />
                    <Text>Label</Text>
                    <input
                        style={inputStyle}
                        value={profile.nameplate?.label ?? ""}
                        onChange={e => profile.nameplate && save({
                            ...profile,
                            nameplate: { ...profile.nameplate, label: trimOrNull(e.target.value) ?? "" },
                        })}
                    />
                    <Text>Palette</Text>
                    <input
                        style={inputStyle}
                        value={profile.nameplate?.palette ?? ""}
                        onChange={e => profile.nameplate && save({
                            ...profile,
                            nameplate: { ...profile.nameplate, palette: trimOrNull(e.target.value) ?? "" },
                        })}
                    />
                    <Button
                        size="small"
                        variant="dangerPrimary"
                        disabled={!profile.nameplate}
                        onClick={() => save({ ...profile, nameplate: null })}
                    >
                        Clear Nameplate
                    </Button>

                    <Heading tag="h6" style={{ marginBottom: "8px", marginTop: "16px" }}>Profile Effect</Heading>
                    <Text>Sku ID</Text>
                    <input
                        style={inputStyle}
                        value={profile.profileEffect?.skuId ?? ""}
                        onChange={e => save({
                            ...profile,
                            profileEffect: trimOrNull(e.target.value)
                                ? { ...(profile.profileEffect ?? {}), skuId: e.target.value.trim() }
                                : null,
                        })}
                    />
                    <Text>Static Frame URL</Text>
                    <input
                        style={inputStyle}
                        value={profile.profileEffect?.staticFrameSrc ?? ""}
                        onChange={e => profile.profileEffect && save({
                            ...profile,
                            profileEffect: { ...profile.profileEffect, staticFrameSrc: trimOrNull(e.target.value) ?? undefined },
                        })}
                    />
                    <Text>Reduced Motion URL</Text>
                    <input
                        style={inputStyle}
                        value={profile.profileEffect?.reducedMotionSrc ?? ""}
                        onChange={e => profile.profileEffect && save({
                            ...profile,
                            profileEffect: { ...profile.profileEffect, reducedMotionSrc: trimOrNull(e.target.value) ?? undefined },
                        })}
                    />
                    <Button
                        size="small"
                        variant="dangerPrimary"
                        disabled={!profile.profileEffect}
                        onClick={() => save({ ...profile, profileEffect: null })}
                    >
                        Clear Effect
                    </Button>
                </div>

                <div style={{ background: "var(--background-secondary)", borderRadius: "8px", padding: "12px" }}>
                    <Heading tag="h5" style={{ marginBottom: "8px" }}>Colors & Styles</Heading>

                    <Heading tag="h6" style={{ marginBottom: "8px" }}>Profile Gradient</Heading>
                    {profile.themeColors && (
                        <div
                            style={{
                                height: "48px",
                                borderRadius: "8px",
                                marginBottom: "12px",
                                background: `linear-gradient(90deg, ${colorToHex(profile.themeColors[0])}, ${colorToHex(profile.themeColors[1])})`,
                            }}
                        />
                    )}
                    <div style={{ display: "flex", gap: "16px", flexWrap: "wrap", alignItems: "flex-end" }}>
                        <ColorPicker
                            color={profile.themeColors?.[0] ?? DEFAULT_THEME[0]}
                            label={<BaseText size="xs" style={{ marginTop: "4px" }}>Primary</BaseText>}
                            onChange={(color: number) => save({
                                ...profile,
                                themeColors: [
                                    color,
                                    profile.themeColors?.[1] ?? DEFAULT_THEME[1],
                                ],
                            })}
                        />
                        <ColorPicker
                            color={profile.themeColors?.[1] ?? DEFAULT_THEME[1]}
                            label={<BaseText size="xs" style={{ marginTop: "4px" }}>Accent</BaseText>}
                            onChange={(color: number) => save({
                                ...profile,
                                themeColors: [
                                    profile.themeColors?.[0] ?? DEFAULT_THEME[0],
                                    color,
                                ],
                            })}
                        />
                    </div>
                    <Button
                        size="small"
                        variant="dangerPrimary"
                        style={{ marginTop: "8px" }}
                        disabled={profile.themeColors == null}
                        onClick={() => save({ ...profile, themeColors: null })}
                    >
                        Clear Gradient
                    </Button>

                    <Heading tag="h6" style={{ marginBottom: "8px", marginTop: "16px" }}>Accent Color</Heading>
                    <ColorPicker
                        color={profile.accentColor ?? 0x5865f2}
                        label={<BaseText size="xs" style={{ marginTop: "4px" }}>Accent</BaseText>}
                        onChange={(color: number) => save({ ...profile, accentColor: color })}
                    />
                    <Button
                        size="small"
                        variant="dangerPrimary"
                        style={{ marginTop: "8px" }}
                        disabled={profile.accentColor == null}
                        onClick={() => save({ ...profile, accentColor: null })}
                    >
                        Clear Accent
                    </Button>

                    <Heading tag="h6" style={{ marginBottom: "8px", marginTop: "16px" }}>Display Name Styles</Heading>
                    <Text>Font ID</Text>
                    <input
                        style={inputStyle}
                        value={profile.displayNameStyles?.font_id ?? ""}
                        onChange={e => {
                            const font_id = parseNum(e.target.value);
                            const effect_id = profile.displayNameStyles?.effect_id;
                            save({
                                ...profile,
                                displayNameStyles: font_id != null && effect_id != null
                                    ? { font_id, effect_id, colors: profile.displayNameStyles?.colors ?? [] }
                                    : null,
                            });
                        }}
                    />
                    <Text>Effect ID</Text>
                    <input
                        style={inputStyle}
                        value={profile.displayNameStyles?.effect_id ?? ""}
                        onChange={e => {
                            const effect_id = parseNum(e.target.value);
                            const font_id = profile.displayNameStyles?.font_id;
                            save({
                                ...profile,
                                displayNameStyles: font_id != null && effect_id != null
                                    ? { font_id, effect_id, colors: profile.displayNameStyles?.colors ?? [] }
                                    : null,
                            });
                        }}
                    />
                    <div style={{ display: "flex", gap: "16px", flexWrap: "wrap", alignItems: "flex-end" }}>
                        {[0, 1, 2].map(i => (
                            <ColorPicker
                                key={i}
                                color={profile.displayNameStyles?.colors?.[i] ?? 0xffffff}
                                label={<BaseText size="xs" style={{ marginTop: "4px" }}>Color {i + 1}</BaseText>}
                                onChange={(color: number) => {
                                    const base = profile.displayNameStyles ?? { font_id: 0, effect_id: 0, colors: [] };
                                    const colors = [...base.colors];
                                    colors[i] = color;
                                    save({ ...profile, displayNameStyles: { ...base, colors } });
                                }}
                            />
                        ))}
                    </div>
                    <Button
                        size="small"
                        variant="dangerPrimary"
                        style={{ marginTop: "8px" }}
                        disabled={!profile.displayNameStyles}
                        onClick={() => save({ ...profile, displayNameStyles: null })}
                    >
                        Clear Styles
                    </Button>
                </div>

                <div style={{ background: "var(--background-secondary)", borderRadius: "8px", padding: "12px" }}>
                    <Heading tag="h5" style={{ marginBottom: "8px" }}>Clan Tag</Heading>
                    <Text>Guild ID</Text>
                    <input
                        style={inputStyle}
                        value={profile.primaryGuild?.identityGuildId ?? ""}
                        onChange={e => save({
                            ...profile,
                            primaryGuild: {
                                identityGuildId: e.target.value,
                                tag: profile.primaryGuild?.tag ?? "",
                                badge: profile.primaryGuild?.badge ?? "",
                                identityEnabled: profile.primaryGuild?.identityEnabled,
                            },
                        })}
                    />
                    <Text>Tag</Text>
                    <input
                        style={inputStyle}
                        value={profile.primaryGuild?.tag ?? ""}
                        onChange={e => profile.primaryGuild && save({
                            ...profile,
                            primaryGuild: { ...profile.primaryGuild, tag: e.target.value },
                        })}
                    />
                    <Text>Badge Hash</Text>
                    <select
                        style={inputStyle}
                        value={profile.primaryGuild?.badge ?? ""}
                        onChange={e => profile.primaryGuild && save({
                            ...profile,
                            primaryGuild: { ...profile.primaryGuild, badge: e.target.value },
                        })}
                    >
                        <option value="">Select a badge...</option>
                        {GUILD_TAG_BADGES.map(badge => (
                            <option key={badge.id} value={badge.id}>{badge.name}</option>
                        ))}
                    </select>
                    {profile.primaryGuild?.badge && (
                        <div style={{ marginTop: "8px" }}>
                            <img
                                src={GUILD_TAG_BADGES.find(b => b.id === profile.primaryGuild?.badge)?.image}
                                alt="Selected badge"
                                style={{ width: "32px", height: "32px" }}
                            />
                        </div>
                    )}
                    <Button
                        size="small"
                        variant="dangerPrimary"
                        disabled={!profile.primaryGuild}
                        onClick={() => save({ ...profile, primaryGuild: null })}
                    >
                        Clear
                    </Button>
                </div>

                <div style={{ background: "var(--background-secondary)", borderRadius: "8px", padding: "12px" }}>
                    <Heading tag="h5" style={{ marginBottom: "8px" }}>Data Management</Heading>

                    <Text>Preset Name</Text>
                    <input
                        style={inputStyle}
                        value={presetName}
                        placeholder="preset name"
                        onChange={e => setPresetName(e.target.value)}
                    />
                    <Button size="small" disabled={!trimOrNull(presetName)} onClick={saveNamedPreset}>
                        Save Preset
                    </Button>

                    {presets.length > 0 && (
                        <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "12px" }}>
                            {presets.map(preset => (
                                <div key={preset.name} style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                                    <Text style={{ flex: 1 }}>{preset.name}</Text>
                                    <Button size="small" onClick={() => loadNamedPreset(preset)}>Load</Button>
                                    <Button size="small" variant="dangerPrimary" onClick={() => deleteNamedPreset(preset.name)}>Delete</Button>
                                </div>
                            ))}
                        </div>
                    )}

                    <div style={{ display: "flex", gap: "8px", marginTop: "12px", flexWrap: "wrap" }}>
                        <Button size="small" onClick={exportProfile}>Export JSON</Button>
                        <Button size="small" onClick={loadFromStorage}>Load from Storage</Button>
                    </div>

                    <Text style={{ marginTop: "12px" }}>Import JSON</Text>
                    <textarea
                        style={textareaStyle}
                        value={importJson}
                        placeholder="{}"
                        onChange={e => setImportJson(e.target.value)}
                    />
                    <Button size="small" disabled={!importJson.trim()} onClick={importProfile}>
                        Import
                    </Button>
                </div>
            </div>

            <div style={{ background: "var(--background-secondary)", borderRadius: "8px", padding: "12px" }}>
                <Heading tag="h5" style={{ marginBottom: "8px" }}>Account Creation Date</Heading>

                <Text>Custom Date</Text>
                <input
                    type="date"
                    style={inputStyle}
                    value={timestampToDateInput(profile.accountDate)}
                    onChange={e => save({ ...profile, accountDate: dateInputToTimestamp(e.target.value) })}
                />

                {realAccountDate != null && (
                    <Text style={{ marginBottom: "8px", color: "var(--text-muted)" }}>
                        Actual: {new Date(realAccountDate).toLocaleDateString()}
                    </Text>
                )}

                <Button
                    size="small"
                    disabled={profile.accountDate == null}
                    onClick={() => save({ ...profile, accountDate: null })}
                >
                    Clear
                </Button>
            </div>

            <div style={{ background: "var(--background-secondary)", borderRadius: "8px", padding: "12px" }}>
                <Heading tag="h5">Your Badges</Heading>
                <Text>Selected badges appear on your profile, in View Badges, and in Customize your badges. Visibility and order changes save locally straight away. Discord may put extra badges in the profile overflow menu.</Text>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "12px" }}>
                    {orderProfileBadges(getDisplayEntries(profile.badges), profile, entry => customBadgeId(UserStore.getCurrentUser()?.id ?? "", entry)).map(entry => {
                        const id = customBadgeId(UserStore.getCurrentUser()?.id ?? "", entry);
                        const hidden = profile.hiddenBadgeIds.includes(id);
                        return (
                            <div key={entry.id} style={{ padding: "8px", borderRadius: "8px", background: "var(--background-tertiary)", display: "flex", alignItems: "center", gap: "8px" }}>
                                <img src={entry.image} alt={entry.name} title={entry.name} style={{ width: "28px", height: "28px", opacity: hidden ? 0.35 : 1 }} />
                                <Button size="small" onClick={() => save({ ...profile, hiddenBadgeIds: hidden ? profile.hiddenBadgeIds.filter(value => value !== id) : [...profile.hiddenBadgeIds, id] })}>{hidden ? "Show" : "Hide"}</Button>
                                <Button size="small" aria-label={`Move ${entry.name} earlier`} onClick={() => moveBadge(entry, -1)}>←</Button>
                                <Button size="small" aria-label={`Move ${entry.name} later`} onClick={() => moveBadge(entry, 1)}>→</Button>
                            </div>
                        );
                    })}
                </div>
            </div>

            <div style={{ background: "var(--background-secondary)", borderRadius: "8px", padding: "12px" }}>
                <Heading tag="h5" style={{ marginBottom: "12px" }}>Badge Presets</Heading>
                <input aria-label="Search badge presets" style={inputStyle} value={badgeSearch} placeholder="Search all badges..." onChange={event => setBadgeSearch(event.target.value)} />
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {PRESETS.filter(cat => !badgeSearch || cat.badges.some(preset => `${cat.category} ${preset.name}`.toLowerCase().includes(badgeSearch.toLowerCase()))).map(cat => (
                        <div key={cat.category}>
                            <div
                                onClick={() => setOpenCategory(openCategory === cat.category ? null : cat.category)}
                                style={{ cursor: "pointer", padding: "6px 8px", background: "var(--background-tertiary)", borderRadius: "4px", display: "flex", justifyContent: "space-between", alignItems: "center" }}
                            >
                                <Text style={{ fontWeight: 600 }}>{cat.category}</Text>
                                <Text>{openCategory === cat.category ? "▲" : "▼"}</Text>
                            </div>
                            {(badgeSearch || openCategory === cat.category) && (
                                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", padding: "8px 4px" }}>
                                    {cat.badges.filter(preset => !badgeSearch || `${cat.category} ${preset.name}`.toLowerCase().includes(badgeSearch.toLowerCase())).map(preset => (
                                        <button
                                            key={preset.name}
                                            title={preset.name}
                                            type="button"
                                            aria-label={`Add ${preset.name}`}
                                            disabled={profile.badges.some(entry => entry.name === preset.name || entry.image === preset.image)}
                                            onClick={() => addPreset(preset)}
                                            style={{ cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: "4px", padding: "6px", border: 0, borderRadius: "6px", background: "var(--background-tertiary)", width: "64px" }}
                                        >
                                            <img src={preset.image} alt="" style={{ width: "24px", height: "24px" }} />
                                            <Text style={{ fontSize: "10px", textAlign: "center", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", width: "100%" }}>{preset.name}</Text>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            </div>

            {profile.badges.map(badge => (
                <div key={badge.id} style={{ background: "var(--background-secondary)", borderRadius: "8px", padding: "12px", display: "flex", flexDirection: "column", gap: "4px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                        <Heading tag="h5" style={{ margin: 0 }}>{badge.name || "Badge"}</Heading>
                        {badge.image && <img src={badge.image} title={badge.description} style={{ width: "24px", height: "24px" }} />}
                    </div>

                    <Text>Name</Text>
                    <input style={inputStyle} value={badge.name} onChange={e => updateBadge(badge.id, "name", e.target.value)} />

                    {badge.badgeType !== "lastmeadow" && badge.badgeType !== "orbs" && (
                        <>
                            <Text>Description</Text>
                            <input style={inputStyle} value={badge.description} onChange={e => updateBadge(badge.id, "description", e.target.value)} />
                        </>
                    )}

                    {!isNativeBadge(badge) && (
                        <>
                            <Text>Image URL</Text>
                            <input style={inputStyle} value={badge.image} placeholder="https://i.imgur.com/..." onChange={e => updateBadge(badge.id, "image", e.target.value)} />
                        </>
                    )}

                    <Text>Tooltip image URL</Text>
                    <input style={inputStyle} value={badge.largeImage ?? ""} placeholder="Automatic Discord artwork" onChange={e => updateBadge(badge.id, "largeImage", e.target.value)} />
                    <Text>Animated tooltip image URL</Text>
                    <input style={inputStyle} value={badge.animatedImage ?? ""} placeholder="Optional animated artwork" onChange={e => updateBadge(badge.id, "animatedImage", e.target.value)} />
                    <Text>Tooltip text</Text>
                    <input style={inputStyle} value={badge.tooltipText ?? ""} placeholder="Automatic badge details (e.g. 250 games played)" onChange={e => updateBadge(badge.id, "tooltipText", e.target.value || undefined)} />

                    {getBadgeStatConfig(badge) && (
                        <>
                            <Text>{getBadgeStatConfig(badge)?.label}</Text>
                            <input
                                type="number"
                                min={0}
                                max={Number.MAX_SAFE_INTEGER}
                                step={getBadgeStatConfig(badge)?.step}
                                aria-label={`${getBadgeStatConfig(badge)?.label} for ${badge.name}`}
                                style={inputStyle}
                                value={badge.statValue ?? ""}
                                placeholder="Automatic"
                                onChange={e => updateBadgeStat(badge, e.currentTarget.valueAsNumber)}
                            />
                            <Text style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                                {formatBadgeStat(badge) ?? "Leave blank to use the automatic value."}
                            </Text>
                        </>
                    )}

                    {getBadgeStatConfig(badge)?.unit === "years" && (
                        <>
                            <Text>Additional months</Text>
                            <input type="number" min={0} max={11} step={1} style={inputStyle}
                                aria-label={`Additional account age months for ${badge.name}`}
                                value={badge.statMonths ?? ""} placeholder="Automatic"
                                onChange={e => updateBadgeMonths(badge, e.currentTarget.valueAsNumber)} />
                        </>
                    )}

                    <Text>Unlocked date</Text>
                    <input type="date" style={inputStyle} aria-label={`Unlocked date for ${badge.name}`}
                        value={timestampToDateInput(badge.unlockedAt)}
                        onChange={e => updateBadge(badge.id, "unlockedAt", dateInputToTimestamp(e.target.value) ?? undefined)} />
                    <Text>Rarity</Text>
                    <select style={inputStyle} aria-label={`Rarity for ${badge.name}`}
                        value={badge.rarity ?? ""} onChange={e => updateBadge(badge.id, "rarity", e.target.value ? Number(e.target.value) : undefined)}>
                        <option value="">Automatic</option>
                        <option value={1}>Common</option>
                        <option value={2}>Rare</option>
                        <option value={3}>Epic</option>
                        <option value={5}>Mythic</option>
                    </select>

                    {(badge.badgeType === "nitro" || badge.badgeType === "boost") && (
                        <>
                            <Text>{badge.badgeType === "nitro" ? "Subscriber Since" : "Boosting Since"}</Text>
                            <input
                                type="date"
                                style={inputStyle}
                                value={timestampToDateInput(badge.sinceDate)}
                                onChange={e => updateBadgeSinceDate(badge.id, e.target.value)}
                            />
                        </>
                    )}

                    {badge.badgeType === "lastmeadow" && (
                        <>
                            <Text>Level</Text>
                            <input
                                type="number"
                                min={1}
                                style={inputStyle}
                                value={badge.level ?? 1}
                                onChange={e => updateBadgeLevel(badge.id, Math.max(1, parseInt(e.target.value) || 1))}
                            />
                        </>
                    )}

                    {badge.badgeType === "orbs" && (
                        <>
                            <Text>Rank</Text>
                            <input
                                style={inputStyle}
                                value={badge.description}
                                placeholder="Apprentice"
                                onChange={e => updateBadge(badge.id, "description", e.target.value)}
                            />
                        </>
                    )}

                    {badge.badgeType !== "nitro" && badge.badgeType !== "boost" && badge.badgeType !== "lastmeadow" && badge.badgeType !== "orbs" && (
                        <>
                            <Text>Link</Text>
                            <input style={inputStyle} value={badge.link} placeholder="https://..." onChange={e => updateBadge(badge.id, "link", e.target.value)} />
                        </>
                    )}

                    {!isNativeBadge(badge) && (
                        <>
                            <Text>Position</Text>
                            <select value={badge.position} onChange={e => updateBadge(badge.id, "position", e.target.value)} style={inputStyle}>
                                <option value="END">End</option>
                                <option value="START">Start</option>
                            </select>
                        </>
                    )}

                    <Button variant="dangerPrimary" size="small" style={{ marginTop: "8px" }} onClick={() => removeBadge(badge.id)}>
                        Remove
                    </Button>
                </div>
            ))}

            <Button size="small" onClick={addBadge}>+ Add Custom Badge</Button>

            <div style={{ background: "var(--background-secondary)", borderRadius: "8px", padding: "12px" }}>
                <Heading tag="h5" style={{ marginBottom: "12px" }}>Connected Accounts</Heading>

                {profile.connectedAccounts.map(account => (
                    <div key={account.id} style={{ background: "var(--background-tertiary)", borderRadius: "8px", padding: "12px", marginBottom: "8px", display: "flex", flexDirection: "column", gap: "8px" }}>
                        <Text>Platform Type</Text>
                        <select
                            style={{ ...inputStyle, color: "var(--text-normal)", backgroundColor: "var(--background-tertiary)" }}
                            value={account.type}
                            onChange={e => updateConnectedAccount(account.id, "type", e.target.value)}
                        >
                            <option value="battlenet">Battle.net</option>
                            <option value="epic">Epic Games</option>
                            <option value="github">GitHub</option>
                            <option value="instagram">Instagram</option>
                            <option value="playstation">PlayStation Network</option>
                            <option value="reddit">Reddit</option>
                            <option value="spotify">Spotify</option>
                            <option value="steam">Steam</option>
                            <option value="tiktok">TikTok</option>
                            <option value="twitter">Twitter/X</option>
                            <option value="twitch">Twitch</option>
                            <option value="xbox">Xbox</option>
                            <option value="youtube">YouTube</option>
                            <option value="domain">Domain</option>
                        </select>

                        <Text>Username/Name</Text>
                        <input
                            style={inputStyle}
                            value={account.name}
                            placeholder="@username"
                            onChange={e => updateConnectedAccount(account.id, "name", e.target.value)}
                        />

                        <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer" }}>
                            <input
                                type="checkbox"
                                checked={account.verified}
                                onChange={e => updateConnectedAccount(account.id, "verified", e.target.checked)}
                            />
                            <Text style={{ margin: 0 }}>Verified</Text>
                        </label>

                        <Button variant="dangerPrimary" size="small" onClick={() => removeConnectedAccount(account.id)}>
                            Remove
                        </Button>
                    </div>
                ))}

                <Button size="small" onClick={addConnectedAccount}>+ Add Connected Account</Button>
            </div>
        </div>
    );
}

const settings = definePluginSettings({
    syncEnabled: {
        type: OptionType.BOOLEAN,
        description: "Upload your profile and fetch others (requires sync API URL)",
        default: true,
    },
    apiUrl: {
        type: OptionType.STRING,
        description: "Sync API base URL (You can self-host this!)",
        default: "https://customprofiles.paragn.lol/",
    },
    showOriginalProfiles: {
        type: OptionType.BOOLEAN,
        description: "Show original profiles instead of spoofed ones from other users",
        default: false,
    },
    profile: {
        type: OptionType.COMPONENT,
        description: "",
        component: ProfileEditor
    }
});

export default definePlugin({
    name: "CustomProfiles",
    description: "Custom profile editor with sync between plugin users",
    authors: [{ name: "iitten", id: 1322389041030762538n }],
    dependencies: ["BadgeAPI"],
    settings,

    patches: [
        {
            find: '"BadgeDirectoryStore"',
            replacement: [
                {
                    match: /getBadges\((\i)\)\{(.*?)\}(?=hasCatalogFor\()/,
                    replace: "getBadges($1){return $self.mergeDirectoryBadges($1,(()=>{$2})());}"
                },
                {
                    match: /getBadgeById\((\i),(\i)\)\{/,
                    replace: "$&const customProfilesBadge=$self.getDirectoryBadge($1,$2);if(customProfilesBadge)return customProfilesBadge;"
                }
            ]
        },
        {
            find: "BadgeSocialComparison",
            replacement: [
                {
                    match: /function \i\((\i)\)\{(?=if\(\1\.badge_id===\i\.\$\.PREMIUM_TENURE\|\|\1\.badge_id===\i\.\$\.GUILD_BOOSTER\)return function)/,
                    replace: "$&const customProfilesLabel=$self.getComparisonLabel($1);if(customProfilesLabel!==undefined)return customProfilesLabel;"
                },
                {
                    match: /getBadgeById\((\i)\.badge_id,(\i)\)(?=:void 0,\[\1,\2\]\))/,
                    replace: "getBadgeById($self.getComparisonBadgeId($1,$2),$2)"
                }
            ]
        },
        {
            find: "premium_tenure_72_month_v2:1",
            replacement: [
                {
                    match: /function \i\((\i)\)\{(?=let \i=\i\[\1\];)/,
                    replace: "$&if($self.isCustomBadgeId($1))return $1;"
                },
                {
                    match: /function \i\((\i)\)\{(?=return \i\.get\(\1\)\?\?)/,
                    replace: "$&if($self.isCustomBadgeId($1))return $1;"
                }
            ]
        },
        {
            find: /reorderableBadgeIds:\i,hiddenBadgeIds:\i,canReorder:/,
            replacement: [
                {
                    match: /function \i\((\i)\)\{(?=var \i;let \i=\i\(\),\i=null!=\i&&\()/,
                    replace: "$&if($self.saveBadgeOrder($1))return;"
                },
                {
                    match: /\i:function\((\i)\)\{(?=var \i,\i;let \i,\i,\{badgeId:)/,
                    replace: "$&if($self.saveBadgeVisibility($1))return;"
                }
            ]
        },
        {
            find: 'USER_PROFILE_SETTINGS_SET_PENDING_CHANGES:function',
            replacement: {
                match: /USER_PROFILE_SETTINGS_SET_PENDING_CHANGES:function\((\i)\)\{/,
                replace: "$&$1=$self.sanitizeBadgeChanges($1);"
            }
        },
        {
            find: '"BADGE_DIRECTORY_FETCH_START"',
            replacement: [
                {
                    match: /async function \i\((\i),(\i)\)\{(?=let \i=\2\?\?)/,
                    replace: "$&if($self.isCustomBadgeId($1)){const nativeBadgeId=$self.resolveNativeBadgeId($1,$2);if(nativeBadgeId==null)return;$1=nativeBadgeId;}"
                },
                {
                    match: /\i:function\((\i),(\i)\)\{(?=let \i=\2\?\?)/,
                    replace: "$&if($self.isCustomBadgeId($1)){const nativeBadgeId=$self.resolveNativeBadgeId($1,$2);if(nativeBadgeId==null)return Promise.resolve();$1=nativeBadgeId;}"
                },
                {
                    match: /\i:async function\((\i)\)\{(?=let \i=\i.default.getCurrentUser)/,
                    replace: "$&if($self.isCustomBadgeId($1))return;"
                }
            ]
        },
        {
            find: '"UserProfileStore"',
            replacement: [
                {
                    match: /(?<=getUserProfile\(\i\){return )(.+?)(?=})/,
                    replace: "$self.profileHook($1)"
                },
                {
                    match: /(?<=getGuildMemberProfile\(\i,\i\){return )(.+?)(?=})/,
                    replace: "$self.guildProfileHook($1)"
                },
            ],
        },
        {
            find: ':"SHOULD_LOAD");',
            replacement: {
                match: /\i(?:\?)?.getPreviewBanner\(\i,\i,\i\)(?=.{0,100}"COMPLETE")/,
                replace: "$self.patchBannerUrl(arguments[0])||$&"
            }
        },
    ],

    profileHook,
    guildProfileHook,
    getOwnAvatarDecoration,
    mergeDirectoryBadges,
    getDirectoryBadge,
    getComparisonBadgeId,
    getComparisonLabel,
    isCustomBadgeId,
    resolveNativeBadgeId,
    saveBadgeOrder,
    saveBadgeVisibility,
    sanitizeBadgeChanges,

    patchBannerUrl({ displayProfile }: { displayProfile?: { userId?: string; }; }) {
        const bannerUrl = getEffectiveProfile(displayProfile?.userId)?.bannerUrl;
        if (bannerUrl) return bannerUrl;
    },

    flux: {
        CONNECTION_OPEN() {
            loadProfile().catch(e => console.error("[CustomProfiles] load failed", e));
        },
    },

    start() {
        initRuntimePatches();
        startSyncInterval();
        loadProfile().catch(e => console.error("[CustomProfiles] load failed", e));
    },

    stop() {
        stopSyncInterval();
        remoteProfiles.clear();
        cachedProfile = { ...DEFAULT_PROFILE };
        profileOwnerId = null;
        avatarOverrideRevision = 0;
        removeAccountDatePatch();
        removeUserStorePatches();
        removeUserTagPatch();
        removeUserCreatedAtPatch();
        removeUsernameUtilsPatches();
        removeDisplayProfileUtilsPatches();
        removeIconUtilsAvatarPatches();
        removeUserAvatarMethodPatch();
        clearPremiumOverride();
        emitProfileChanges();
    }
});
