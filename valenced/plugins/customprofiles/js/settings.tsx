/**
 * Settings UI for CustomProfiles (Valenced).
 *
 * Built with Discord's own design system components, matching the layout of
 * the desktop plugin: profile fields, the badge preset browser, the active
 * badge list, and named presets with JSON import/export.
 */

import Page from "@valenced/components/Page";
import { ToastActionCreators } from "@valenced/discord/actions";
import { Design } from "@valenced/discord/design";
import { Clipboard } from "@valenced/externals/react-native-clipboard";
import React, { useEffect, useState } from "react";
import { Image, Pressable, ScrollView, View } from "react-native";
import { PRESETS } from "./badges";
import { diagnostics, snapshot, subscribeDiagnostics } from "./diagnostics";
import {
	DEFAULT_PROFILE,
	DEFAULT_SETTINGS,
	normalizeProfileData,
	type BadgeEntry,
	type ProfileData,
	type SavedPreset,
	type Settings as CustomProfilesSettings,
} from "./profile";
import type { PluginSettingsComponent } from "@valenced/plugins/types";

const {
	Button,
	Card,
	TableRow,
	TableRowGroup,
	TableSwitchRow,
	Text,
	TextInput,
} = Design;

type Props = Parameters<PluginSettingsComponent<{ jsonStorage: CustomProfilesSettings }>>[0];

function presetToEntry(preset: (typeof PRESETS)[number]["badges"][number]): BadgeEntry {
	return {
		id: Math.random().toString(36).slice(2),
		name: preset.name,
		description: preset.description,
		image: preset.image,
		link: preset.link ?? "",
		position: "END",
		discordBadgeId: preset.discordBadgeId,
		discordIcon: preset.discordIcon,
		badgeType: preset.badgeType,
		sinceDate:
			preset.badgeType === "nitro" || preset.badgeType === "boost"
				? Date.now()
				: null,
	};
}

export default function SettingsComponent({ api }: Props) {
	const { jsonStorage: storage } = api;
	const settings = storage.use();
	const profile: ProfileData = normalizeProfileData(settings?.profile);
	const presets: SavedPreset[] = settings?.presets ?? [];
	const enabled = settings?.enabled ?? DEFAULT_SETTINGS.enabled;
	const showAll = settings?.showAll ?? DEFAULT_SETTINGS.showAll;

	const [openCategory, setOpenCategory] = useState<string | null>(null);
	const [presetName, setPresetName] = useState("");
	const [importJson, setImportJson] = useState("");

	// Re-render whenever a patch reports in.
	const [, setDiagTick] = useState(0);
	useEffect(() => subscribeDiagnostics(() => setDiagTick(t => t + 1)), []);

	const saveProfile = (patch: Partial<ProfileData>) =>
		storage.set({ profile: { ...profile, ...patch } });

	const addPreset = (preset: (typeof PRESETS)[number]["badges"][number]) =>
		saveProfile({ badges: [...profile.badges, presetToEntry(preset)] });

	const removeBadge = (id: string) =>
		saveProfile({ badges: profile.badges.filter(badge => badge.id !== id) });

	const saveNamedPreset = async () => {
		const name = presetName.trim();
		if (!name) return;
		const updated: SavedPreset[] = [
			{ name, profile, savedAt: Date.now() },
			...presets.filter(preset => preset.name !== name),
		];
		setPresetName("");
		await storage.set({ presets: updated });
	};

	const loadNamedPreset = (preset: SavedPreset) =>
		storage.set({ profile: preset.profile });

	const deleteNamedPreset = (name: string) =>
		storage.set({ presets: presets.filter(preset => preset.name !== name) });

	const exportProfile = () => {
		Clipboard.setString(JSON.stringify(profile, null, 2));
		ToastActionCreators.open("customprofiles-export", {
			text: "Profile JSON copied to clipboard",
			variant: "success",
		});
	};

	const importProfile = () => {
		try {
			const parsed = normalizeProfileData(JSON.parse(importJson));
			storage.set({ profile: parsed });
			setImportJson("");
			ToastActionCreators.open("customprofiles-import", {
				text: "Profile imported",
				variant: "success",
			});
		} catch {
			ToastActionCreators.open("customprofiles-import-error", {
				text: "Invalid profile JSON",
				variant: "critical",
			});
		}
	};

	return (
		<ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 24 }}>
			<Page>
				<TableRowGroup title="CustomProfiles">
					<TableSwitchRow
						label="Enabled"
						subLabel="Applies every override below to your own profile."
						value={enabled}
						onValueChange={value => storage.set({ enabled: value })}
					/>
					<TableSwitchRow
						label="Show all badges"
						subLabel="Remove Discord's six-badge profile limit."
						value={showAll}
						onValueChange={value => storage.set({ showAll: value })}
					/>
				</TableRowGroup>

				<TableRowGroup title="Profile">
					<TextInput
						label="Display Name"
						value={profile.globalName ?? ""}
						placeholder="global name"
						onChange={value =>
							saveProfile({ globalName: value.trim() || null })
						}
					/>
					<TextInput
						label="Username"
						value={profile.username ?? ""}
						placeholder="username"
						onChange={value =>
							saveProfile({
								username: value.trim().replace(/^@/, "") || null,
							})
						}
					/>
					<TextInput
						label="Bio"
						value={profile.bio ?? ""}
						placeholder="bio"
						multiline
						onChange={value => saveProfile({ bio: value.trim() || null })}
					/>
					<TextInput
						label="Pronouns"
						value={profile.pronouns ?? ""}
						placeholder="they/them"
						onChange={value =>
							saveProfile({ pronouns: value.trim() || null })
						}
					/>
					<TextInput
						label="Avatar URL"
						value={profile.avatarUrl ?? ""}
						placeholder="https://..."
						onChange={value =>
							saveProfile({ avatarUrl: value.trim() || null })
						}
					/>
					<TextInput
						label="Banner URL"
						value={profile.bannerUrl ?? ""}
						placeholder="https://..."
						onChange={value =>
							saveProfile({ bannerUrl: value.trim() || null })
						}
					/>
					<TextInput
						label="Account Creation Date"
						value={profile.accountDate ? isoDate(profile.accountDate) : ""}
						placeholder="YYYY-MM-DD"
						onChange={value => saveProfile({ accountDate: parseDate(value) })}
					/>
					<TableRow
						label="Clear profile overrides"
						subLabel="Reset every field and badge above."
						onPress={() => saveProfile({ ...DEFAULT_PROFILE })}
					/>
				</TableRowGroup>

				<TableRowGroup title="Badges — tap to add">
					{PRESETS.map(category => (
						<React.Fragment key={category.category}>
							<TableRow
								label={category.category}
								arrow={openCategory === category.category}
								onPress={() =>
									setOpenCategory(
										openCategory === category.category
											? null
											: category.category,
									)
								}
							/>
							{openCategory === category.category && (
								<Card>
									<View
										style={{
											flexDirection: "row",
											flexWrap: "wrap",
											gap: 8,
											padding: 4,
										}}
									>
										{category.badges.map(preset => (
											<Pressable
												key={preset.name}
												onPress={() => addPreset(preset)}
												accessibilityRole="button"
												accessibilityLabel={`Add ${preset.name}`}
												style={{
													width: 64,
													alignItems: "center",
													gap: 4,
													padding: 6,
													borderRadius: 8,
												}}
											>
												<Image
													source={{ uri: preset.image }}
													style={{ width: 24, height: 24 }}
												/>
												<Text
													numberOfLines={1}
													variant="text-xs/medium"
													color="text-muted"
												>
													{preset.name}
												</Text>
											</Pressable>
										))}
									</View>
								</Card>
							)}
						</React.Fragment>
					))}
				</TableRowGroup>

				<TableRowGroup
					title="Active badges"
					description="Tap a badge to remove it. Only the highest Nitro and boost tier are shown, like Discord does."
				>
					{profile.badges.length === 0 ? (
						<TableRow label="No badges added yet" />
					) : (
						profile.badges.map(badge => (
							<TableRow
								key={badge.id}
								label={badge.name || "Badge"}
								subLabel={badge.description}
								onPress={() => removeBadge(badge.id)}
							/>
						))
					)}
				</TableRowGroup>
				{profile.hiddenBadgeIds.length > 0 && (
					<TableRowGroup title="Badge visibility">
						<TableRow label="Show hidden badges" subLabel="Restore badges hidden in Customize your badges."
							onPress={() => saveProfile({ hiddenBadgeIds: [] })} />
					</TableRowGroup>
				)}

				<TableRowGroup title="Presets">
					<TextInput
						label="Preset name"
						value={presetName}
						placeholder="preset name"
						onChange={setPresetName}
					/>
					<TableRow
						label="Save current profile as preset"
						onPress={() => {
							void saveNamedPreset();
						}}
					/>
					{presets.map(preset => (
						<View
							key={preset.name}
							style={{
								flexDirection: "row",
								alignItems: "center",
								gap: 8,
								paddingVertical: 6,
								paddingHorizontal: 12,
							}}
						>
							<View style={{ flex: 1 }}>
								<Text variant="text-sm/medium">{preset.name}</Text>
								<Text variant="text-xs/medium" color="text-muted">
									{preset.profile.badges.length} badges
								</Text>
							</View>
							<Button
								text="Load"
								size="sm"
								onPress={() => loadNamedPreset(preset)}
							/>
							<Button
								text="Delete"
								size="sm"
								variant="destructive"
								onPress={() => deleteNamedPreset(preset.name)}
							/>
						</View>
					))}
				</TableRowGroup>

				<TableRowGroup title="Backup">
					<TableRow label="Export profile JSON" onPress={exportProfile} />
					<TextInput
						label="Import JSON"
						value={importJson}
						placeholder="{ ... }"
						multiline
						onChange={setImportJson}
					/>
					<TableRow label="Import profile JSON" onPress={importProfile} />
				</TableRowGroup>

				<TableRowGroup
					title="Diagnostics"
					description="Live state of the badge pipeline. Open a profile, then come back here — the counters show what happened. Copy and send it if badges don't render."
				>
					<TableRow
						label={`useBadges: ${stateLabel(diagnostics.modules.useBadges)}`}
						subLabel={`merges: ${diagnostics.merges} · custom injected: ${diagnostics.customInjected}`}
					/>
					<TableRow
						label={`ProfileBadgeRows: ${stateLabel(diagnostics.modules.ProfileBadgeRows)}`}
						subLabel={`sentinel source fixes: ${diagnostics.sentinelHits}`}
					/>
					<TableRow
						label={`getProfileBadgeIconUrl: ${stateLabel(diagnostics.modules.getProfileBadgeIconUrl)}`}
					/>
					<TableRow
						label={`getBadgeAssetFromCDN: ${stateLabel(diagnostics.modules.getBadgeAssetFromCDN)}`}
					/>
					<TableRow
						label={`BadgeDirectoryStore: ${stateLabel(diagnostics.modules.BadgeDirectoryStore)}`}
						subLabel={`catalog hits: ${diagnostics.catalogHits}`}
					/>
					<TableRow
						label={`SVG badge images: ${stateLabel(diagnostics.modules.svgBadgeImages)}`}
						subLabel="Uses Discord's SVG renderer for evolving badges."
					/>
					<TableRow
						label={`Badge helpers: ${stateLabel(diagnostics.modules.badgeResolvers)}`}
						subLabel={`fetchers ${stateLabel(diagnostics.modules.badgeFetchers)} · customize ${stateLabel(diagnostics.modules.badgeCustomize)} · limit ${stateLabel(diagnostics.modules.badgeLimit)}`}
					/>
					{diagnostics.lastMerge ? (
						<TableRow label="Last merge" subLabel={diagnostics.lastMerge} />
					) : null}
					{diagnostics.lastSentinel ? (
						<TableRow label="Last sentinel" subLabel={diagnostics.lastSentinel} />
					) : null}
					{diagnostics.lastError ? (
						<TableRow label="Last error" subLabel={diagnostics.lastError} />
					) : null}
					<TableRow
						label="Copy diagnostics"
						subLabel="Copies the full report to your clipboard."
						onPress={() => {
							Clipboard.setString(snapshot());
							ToastActionCreators.open("customprofiles-diagnostics", {
								text: "Diagnostics copied to clipboard",
								variant: "success",
							});
						}}
					/>
				</TableRowGroup>
			</Page>
		</ScrollView>
	);
}

function stateLabel(state: string | undefined): string {
	switch (state) {
		case "found":
			return "hooked";
		case "missing":
			return "not on this build";
		case "failed":
			return "failed";
		default:
			return "waiting…";
	}
}

function isoDate(timestamp: number): string {
	const date = new Date(timestamp);
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	return `${year}-${month}-${day}`;
}

function parseDate(value: string): number | null {
	if (!value.trim()) return null;
	const parsed = new Date(`${value.trim()}T12:00:00`);
	return Number.isNaN(parsed.getTime()) ? null : parsed.getTime();
}
