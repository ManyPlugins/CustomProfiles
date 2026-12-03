/**
 * Badge presets for CustomProfiles (Valenced).
 *
 * Data is kept in sync with the desktop Equicord plugin. Icons use Discord's
 * own CDN URLs so badges render identically on mobile.
 *
 * - `discordBadgeId` + `discordIcon` are set for badges Discord renders
 *   natively: they are injected into the client's badge list as regular
 *   Discord badges (the icon hash resolves through Discord's badge CDN).
 * - Custom-icon badges (the new evolving badges, Orbs, Last Meadow) only
 *   carry an image URL and are rendered through an `iconSrc` patch.
 */

export type BadgeType = "nitro" | "boost" | "standard" | "lastmeadow" | "orbs";

export interface PresetBadge {
	name: string;
	description: string;
	image: string;
	discordBadgeId?: string;
	discordIcon?: string;
	badgeType: BadgeType;
	link?: string;
}

export const GUILD_TAG_BADGES = [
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

export const PRESETS: { category: string; badges: PresetBadge[]; }[] = [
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
			{ name: "Gifting Icon", description: "Gifting Icon", image: "https://cdn.discordapp.com/badge-icons/64f2413c9b9803661322aaad25826b62.png", discordBadgeId: "gifting_legend", discordIcon: "64f2413c9b9803661322aaad25826b62", badgeType: "standard" },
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
		],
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
		],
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
		],
	},
	{
		category: "Bot Badges",
		badges: [
			{ name: "Supports Commands", description: "Supports Commands", image: "https://cdn.discordapp.com/badge-icons/6f9e37f9029ff57aef81db857890005e.png", discordBadgeId: "bot_commands", discordIcon: "6f9e37f9029ff57aef81db857890005e", badgeType: "standard" },
			{ name: "Uses Automod", description: "Uses Automod", image: "https://cdn.discordapp.com/badge-icons/f2459b691ac7453ed6039bbcfaccbfcd.png", discordBadgeId: "automod", discordIcon: "f2459b691ac7453ed6039bbcfaccbfcd", badgeType: "standard" },
			{ name: "Premium App", description: "This server has App Name premium", image: "https://cdn.discordapp.com/badge-icons/d2010c413a8da2208b7e4f35bd8cd4ac.png", badgeType: "standard" },
		],
	},
	{
		category: "Account Age",
		badges: [
			{ name: "Account Age: Seed", description: "Having a Discord account for 1 year", image: "https://cdn.discordapp.com/assets/content/dda73966211a0c16533f8fcd9f1f27c27a628ef562927270e79df9b9c5e6cb12.svg", badgeType: "standard" },
			{ name: "Account Age: Sprout", description: "Having a Discord account for 2 years", image: "https://cdn.discordapp.com/assets/content/74e1884f930b0d69986f92aeea77d3ff3d3d00c540f386b63e6ebb382d5e927d.svg", badgeType: "standard" },
			{ name: "Account Age: Bud", description: "Having a Discord account for 4 years", image: "https://cdn.discordapp.com/assets/content/217dab12dcb72d4c95f2863e9dddd5c42003345a001684ea55a736172f32eea1.svg", badgeType: "standard" },
			{ name: "Account Age: Sapling", description: "Having a Discord account for 3 years", image: "https://cdn.discordapp.com/assets/content/26b89419a4f562ab31a1a72eac04833aa1026af937f1d53c088ec258df3db84b.svg", badgeType: "standard" },
			{ name: "Account Age: Blossom", description: "Having a Discord account for 5 years", image: "https://cdn.discordapp.com/assets/content/1db184b6d10a61a37dc30efdc74d587560fac5291c8bb329977e93bb5a312602.svg", badgeType: "standard" },
			{ name: "Account Age: Redwood", description: "Having a Discord account for 6 years", image: "https://cdn.discordapp.com/assets/content/6b0f2ed5be272942eeabea3a0289027d164c7b1ce6a76166d1c928a57db762c5.svg", badgeType: "standard" },
			{ name: "Account Age: Sequoia", description: "Having a Discord account for 7 years", image: "https://cdn.discordapp.com/assets/content/c095e3e73591843a22dc979d1fcfe3d6cf6841d1f51387d208d19f8bed01deb7.svg", badgeType: "standard" },
			{ name: "Account Age: Bristlecone", description: "Having a Discord account for 8 years", image: "https://cdn.discordapp.com/assets/content/867feeff5acd481c80bae557c586718fb5390bbaaa1cbde55fae296a7884e799.svg", badgeType: "standard" },
			{ name: "Account Age: Stromatolite", description: "Having a Discord account for 9 years", image: "https://cdn.discordapp.com/assets/content/a6f4c487be2aa012f41f1fba40e664f914ede9251f4b967d890ab5c065a29fb7.svg", badgeType: "standard" },
			{ name: "Account Age: Primordial", description: "Having a Discord account for 10+ years", image: "https://cdn.discordapp.com/assets/content/1d8caace0299b12bcc469c35ce927e838abd9c645a22fe7c556f4394e57fa79b.svg", badgeType: "standard" },
		],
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
		],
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
		],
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
		],
	},
];