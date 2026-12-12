/** React Native's Image cannot decode Discord's newer SVG badge assets. */
import { getModules } from "@valenced/modules/finders";
import { withProps } from "@valenced/modules/finders/filters";
import { insteadJSX } from "@valenced/react/jsx-runtime";
import type { PluginApi } from "@valenced/plugins/types";
import type { ComponentType } from "react";
import { Image, StyleSheet } from "react-native";
import { PRESETS } from "./badges";
import { fail, setModule } from "./diagnostics";
import { normalizeProfileData, type Settings } from "./profile";

interface SvgModule {
	SvgUri: ComponentType<Record<string, unknown>>;
}

export function setupBadgeImages(api: PluginApi<{ jsonStorage: Settings }>) {
	let SvgUri: SvgModule["SvgUri"] | undefined;
	setModule("svgBadgeImages", "pending");
	api.cleanup(getModules(withProps<SvgModule>("SvgUri"), module => {
		SvgUri = module.SvgUri;
		setModule("svgBadgeImages", "found");
	}, { max: 1 }));

	const presetUrls = new Set(PRESETS.flatMap(category => category.badges.map(badge => badge.image)));
	api.cleanup(insteadJSX(Image, ([type, props, key], jsx) => {
		const source = props?.source;
		const uri = source && !Array.isArray(source) && typeof source === "object" && "uri" in source
			? source.uri : undefined;
		if (!SvgUri || typeof uri !== "string" || !/\.svg(?:[?#]|$)/i.test(uri)) return jsx(type, props, key);
		const selected = normalizeProfileData(api.jsonStorage.cache?.profile).badges;
		if (!presetUrls.has(uri) && !selected.some(badge => badge.image === uri)) return jsx(type, props, key);
		const style = StyleSheet.flatten(props?.style);
		return jsx(SvgUri, {
			uri,
			width: style?.width ?? 24,
			height: style?.height ?? 24,
			style: props?.style,
			accessibilityLabel: props?.accessibilityLabel,
			onError: (error: unknown) => fail(`SVG badge could not load: ${String(error)}`),
		}, key);
	}));
}
