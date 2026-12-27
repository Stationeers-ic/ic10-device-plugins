import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";

import { DevicesByPrefabName, Items } from "@stationeers-ic/ic10";

interface PluginManifest {
	schemaVersion: 1;
	apiVersion: 1;
	id: string;
	version: string;
	name: Record<string, string>;
	description: Record<string, string>;
	authors: string[];
	license: string;
	tags: string[];
	recommendedDevices: string[];
	homepage?: string;
}

interface PackageMetadata {
	displayName: string;
	repository: { url: string };
}

const root = resolve(import.meta.dir, "..");
const pluginsDirectory = join(root, "plugins");
const catalogPath = join(root, "catalog.json");
const semver = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const forbiddenCapabilities: Array<{ pattern: RegExp; label: string }> = [
	{ pattern: /\brequire\s*\(/, label: "module loading" },
	{ pattern: /\bimport\s*\(/, label: "dynamic imports" },
	{ pattern: /\bprocess\b/, label: "process access" },
	{ pattern: /\bBuffer\b/, label: "binary Node.js access" },
	{ pattern: /\bfetch\s*\(/, label: "network access" },
	{ pattern: /\b(?:XMLHttpRequest|WebSocket|EventSource|importScripts)\b/, label: "network access" },
	{ pattern: /\b(?:Deno|Bun)\b/, label: "host runtime access" },
	{ pattern: /\b(?:Worker|SharedArrayBuffer|Atomics)\b/, label: "worker or shared-memory access" },
	{ pattern: /\b(?:eval|Function)\s*\(/, label: "dynamic code execution" },
	{ pattern: /\bWebAssembly\b/, label: "WebAssembly execution" },
	{ pattern: /\b(?:setTimeout|setInterval|setImmediate)\s*\(/, label: "host timers" },
	{ pattern: /\b(?:child_process|fs\/promises|node:|npm:|https?:\/\/)/, label: "external resources" },
];

function assert(condition: unknown, file: string, message: string): asserts condition {
	if (!condition) throw new Error(`${file}: ${message}`);
}

function localizedText(value: unknown, file: string, field: string): Record<string, string> {
	assert(value && typeof value === "object" && !Array.isArray(value), file, `${field} must be an object`);
	const entries = Object.entries(value as Record<string, unknown>);
	assert(
		entries.some(([locale]) => locale === "en"),
		file,
		`${field}.en is required`,
	);
	for (const [locale, text] of entries) {
		assert(/^[a-z]{2}(?:-[A-Za-z0-9]+)*$/.test(locale), file, `${field} has invalid locale ${locale}`);
		assert(typeof text === "string" && text.trim().length > 0, file, `${field}.${locale} must be non-empty`);
	}
	return value as Record<string, string>;
}

function stringArray(value: unknown, file: string, field: string, minimum = 0): string[] {
	assert(Array.isArray(value), file, `${field} must be an array`);
	assert(value.length >= minimum, file, `${field} needs at least ${minimum} entries`);
	assert(
		value.every((entry) => typeof entry === "string" && entry.trim().length > 0),
		file,
		`${field} contains an empty entry`,
	);
	assert(new Set(value).size === value.length, file, `${field} contains duplicates`);
	return value as string[];
}

function manifest(source: string, file: string): PluginManifest {
	const blocks = Array.from(source.matchAll(/\/\*\s*ic10-plugin\s*\r?\n([\s\S]*?)\r?\n\s*\*\//g));
	assert(blocks.length === 1, file, "exactly one ic10-plugin metadata block is required");
	let value: unknown;
	try {
		value = JSON.parse(blocks[0]![1]!);
	} catch (error) {
		throw new Error(`${file}: invalid metadata JSON: ${error instanceof Error ? error.message : String(error)}`);
	}
	assert(value && typeof value === "object" && !Array.isArray(value), file, "metadata must be an object");
	const data = value as Record<string, unknown>;
	assert(data.schemaVersion === 1, file, "schemaVersion must be 1");
	assert(data.apiVersion === 1, file, "apiVersion must be 1");
	assert(typeof data.id === "string" && data.id.length <= 64 && idPattern.test(data.id), file, "invalid plugin id");
	assert(data.id === basename(file, ".cjs"), file, "filename must match the plugin id");
	assert(typeof data.version === "string" && semver.test(data.version), file, "version must use SemVer");
	localizedText(data.name, file, "name");
	localizedText(data.description, file, "description");
	stringArray(data.authors, file, "authors", 1);
	assert(typeof data.license === "string" && data.license.trim().length > 0, file, "license is required");
	const tags = stringArray(data.tags, file, "tags");
	assert(tags.length <= 12 && tags.every((tag) => /^[a-z0-9-]+$/.test(tag)), file, "tags must be lowercase slugs");
	const devices = stringArray(data.recommendedDevices, file, "recommendedDevices");
	for (const device of devices) {
		assert(Object.hasOwn(DevicesByPrefabName, device), file, `unknown recommended device ${device}`);
	}
	if (data.homepage !== undefined) {
		assert(
			typeof data.homepage === "string" &&
				URL.canParse(data.homepage) &&
				new URL(data.homepage).protocol === "https:",
			file,
			"homepage must be an HTTPS URL",
		);
	}
	return data as unknown as PluginManifest;
}

const files = readdirSync(pluginsDirectory, { withFileTypes: true });
assert(
	files.every((entry) => entry.isFile()),
	"plugins/",
	"nested plugin directories are not supported",
);
const plugins = files
	.filter((entry) => entry.name.endsWith(".cjs"))
	.map((entry) => {
		const file = join(pluginsDirectory, entry.name);
		const source = readFileSync(file, "utf8");
		const metadata = manifest(source, entry.name);
		assert(source.length <= 128 * 1024, entry.name, "plugin exceeds the 128 KiB source limit");
		assert(/\bmodule\.exports\s*=/.test(source), entry.name, "module.exports must provide the behavior factory");
		const withoutMetadata = source.replace(/\/\*\s*ic10-plugin\s*\r?\n[\s\S]*?\r?\n\s*\*\//, "");
		for (const capability of forbiddenCapabilities) {
			assert(!capability.pattern.test(withoutMetadata), entry.name, `forbidden ${capability.label}`);
		}
		for (const match of withoutMetadata.matchAll(/\bcreateItem\(\s*["']([^"']+)["']/g)) {
			assert(Items.hasValue(match[1] as any), entry.name, `unknown createItem name ${match[1]}`);
		}
		return {
			...metadata,
			file: `plugins/${entry.name}`,
			sha256: createHash("sha256").update(source, "utf8").digest("hex"),
			size: Buffer.byteLength(source, "utf8"),
		};
	})
	.sort((left, right) => left.id.localeCompare(right.id));

assert(plugins.length > 0, "plugins/", "at least one .cjs plugin is required");
assert(new Set(plugins.map((plugin) => plugin.id)).size === plugins.length, "plugins/", "duplicate plugin ids");
const packageMetadata = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as PackageMetadata;
const output = `${JSON.stringify(
	{
		schemaVersion: 1,
		name: packageMetadata.displayName,
		repository: packageMetadata.repository.url,
		plugins,
	},
	null,
	"\t",
)}\n`;

if (process.argv.includes("--check")) {
	const current = readFileSync(catalogPath, "utf8");
	assert(current === output, "catalog.json", "catalog is stale; run bun run catalog");
	console.log(`Validated ${plugins.length} plugin(s) and catalog.json`);
} else {
	writeFileSync(catalogPath, output);
	console.log(`Generated catalog.json with ${plugins.length} plugin(s)`);
}
