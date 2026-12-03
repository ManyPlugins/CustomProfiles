/**
 * Diagnostics for the badge pipeline.
 *
 * Everything is surfaced two ways: through `api.logger`, which shows up in
 * Discord's own Debug Logs screen (Settings → Valenced → Developer →
 * Debug Logs), and through this store, which the settings UI renders and can
 * copy to the clipboard. When a badge doesn't render, this tells us exactly
 * which link of the chain is missing on the user's Discord build.
 */

type PatchState = "pending" | "found" | "missing" | "failed";

export interface Diagnostics {
	startedAt: number;
	userId?: string;
	modules: Record<string, PatchState>;
	merges: number;
	customInjected: number;
	sentinelHits: number;
	catalogHits: number;
	lastMerge?: string;
	lastSentinel?: string;
	lastError?: string;
}

export const diagnostics: Diagnostics = {
	startedAt: Date.now(),
	modules: {},
	merges: 0,
	customInjected: 0,
	sentinelHits: 0,
	catalogHits: 0,
};

const listeners = new Set<() => void>();

export function subscribeDiagnostics(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

function bump() {
	for (const listener of listeners) listener();
}

export function setModule(name: string, state: PatchState) {
	diagnostics.modules[name] = state;
	bump();
}

export function count(
	key: "merges" | "customInjected" | "sentinelHits" | "catalogHits",
	amount = 1,
) {
	diagnostics[key] += amount;
	bump();
}

export function note(field: "lastMerge" | "lastSentinel", value: string) {
	diagnostics[field] = value.slice(0, 300);
	bump();
}

export function fail(message: string) {
	diagnostics.lastError = message.slice(0, 300);
	bump();
	log(`error: ${message}`);
}

export function setUserId(id: string | undefined) {
	diagnostics.userId = id;
	bump();
}

interface LoggerLike {
	log(message: string): void;
	warn(message: string): void;
	error(message: string): void;
}

let bound: LoggerLike | undefined;

export function bindLogger(logger: LoggerLike | undefined) {
	bound = logger;
}

export function log(message: string) {
	try {
		bound?.log(`[CustomProfiles] ${message}`);
	} catch {
		// Logger unavailable before the init stage; ignore.
	}
}

/**
 * Flips every lookup still pending to `missing`, so the settings UI can show
 * which patch points this Discord build actually has after a grace period.
 */
export function sweepPending() {
	let changed = false;
	for (const [name, state] of Object.entries(diagnostics.modules)) {
		if (state === "pending") {
			diagnostics.modules[name] = "missing";
			log(`${name}: module not found on this build`);
			changed = true;
		}
	}
	if (changed) bump();
}

export function snapshot(): string {
	return JSON.stringify(diagnostics, null, 2);
}