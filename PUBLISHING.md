# Publishing rules

## Package contract

A plugin is exactly one UTF-8 `.cjs` file. It contains both its metadata and its behavior factory. There are no companion images, JSON files, npm packages, build steps, or runtime dependencies.

Use this repository layout:

```text
plugins/<plugin-id>.cjs
```

The filename must equal the lowercase kebab-case `id`, with a maximum length of 64 characters. Source files are limited to 128 KiB and must remain readable for review. Minified or obfuscated submissions are rejected.

Official plugins cannot call `require()`, dynamically import modules, or depend on native modules. All plugins, including manually attached local files, run in an isolated worker VM without Node.js host globals. The following capabilities are forbidden and blocked at both validation and runtime:

- filesystem reads or writes, environment variables, and process execution;
- network requests, downloads, sockets, and external URLs;
- `process`, `require`, `Buffer`, `Deno`, `Bun`, and other host-runtime access;
- dynamic code generation, WebAssembly, additional workers, and shared memory;
- host timers such as `setTimeout`, `setInterval`, and `setImmediate`.

Plugins must implement device behavior through the provided snapshot and device commands. They cannot access the real `Device`, VS Code, the extension host, or arbitrary host objects. Reviewers may reject global side effects, intentionally hanging ticks, unbounded memory growth, or behavior unrelated to the declared purpose. Static source checks are supplemented by VM isolation, so obfuscating a forbidden global does not make it available.

## Embedded metadata

Put exactly one JSON block at the start of the file:

```cjs
/* ic10-plugin
{
  "schemaVersion": 1,
  "apiVersion": 1,
  "id": "furnace-processing",
  "version": "1.0.0",
  "name": {
    "en": "Furnace Processing",
    "ru": "Обработка в печи"
  },
  "description": {
    "en": "Converts supported ore into ingots after Activate is enabled.",
    "ru": "Преобразует поддерживаемую руду в слитки после включения Activate."
  },
  "authors": ["GitHub username or display name"],
  "license": "MIT",
  "tags": ["furnace", "processing"],
  "recommendedDevices": ["StructureFurnace"],
  "homepage": "https://github.com/example/furnace-processing"
}
*/
```

Fields:

| Field                | Rules                                                                                   |
| -------------------- | --------------------------------------------------------------------------------------- |
| `schemaVersion`      | Metadata format version. Currently `1`.                                                 |
| `apiVersion`         | Device plugin runtime contract. Currently `1`.                                          |
| `id`                 | Lowercase kebab-case identifier matching the filename. Stable across updates.           |
| `version`            | Semantic Versioning. Increase it for every published code change.                       |
| `name`               | Localized short names. English is required; Russian and other locale keys are optional. |
| `description`        | Localized explanation of behavior and important timing. English is required.            |
| `authors`            | At least one non-empty attribution string.                                              |
| `license`            | SPDX license identifier, normally `MIT` for this repository.                            |
| `tags`               | Unique lowercase search tags, at most 12.                                               |
| `recommendedDevices` | Unique device `PrefabName` values. They must exist in `@stationeers-ic/ic10`.           |
| `homepage`           | Optional HTTPS source or documentation URL.                                             |

`recommendedDevices` is installation guidance. The store ranks these plugins for matching devices and shows the recommended prefabs; users may attach a plugin to another device when its logic makes sense. Use an empty array for generic behavior. Do not list devices that the plugin has not exercised.

## Runtime contract

Export a factory directly with `module.exports`. The extension invokes the factory independently for every device attachment:

```cjs
module.exports = () => {
	let startedAt;

	return {
		async tick({ device, now, deltaMs, tick, createItem }) {
			const active = device.props?.forceRead("Activate") === 1;
			if (!active) {
				startedAt = undefined;
				return;
			}
			startedAt ??= now;
			if (now - startedAt >= 10_000) {
				device.props?.forceWrite("Activate", 0);
				startedAt = undefined;
			}
		},

		dispose() {
			// Release resources owned by this attachment.
		},
	};
};
```

`tick` fields:

| Field        | Meaning                                                                                                                                                           |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `device`     | Safe IC10 device snapshot with props, slots, memory, reagents, ports, and networks. Reads use the current tick snapshot; writes become validated device commands. |
| `now`        | Monotonic host time in milliseconds.                                                                                                                              |
| `deltaMs`    | Elapsed time since the previous global plugin pass; zero for the first pass.                                                                                      |
| `tick`       | Zero-based global pass number.                                                                                                                                    |
| `createItem` | `createItem(itemName, amount = 1)` creates an IC10 `ItemEntity` for slot operations.                                                                              |

The debugger performs one initial pass before the entry stop and one pass after each global step of all chips. It awaits every asynchronous tick before executing more IC10. Use `now` or `deltaMs` for timers so device mutations stay on debugger pass boundaries. Keep attachment state in the factory closure rather than module globals.

Each tick is limited to one second and 1000 device commands. The worker has a 64 MiB old-generation heap limit and a 16 MiB young-generation limit. Infinite loops, unresolved ticks, excessive allocation, malformed commands, and code-generation attempts terminate the plugin run. Mutations are checked by the extension before they reach the emulator.

Thrown errors stop the debug session and include the device ID and plugin path. Check optional capabilities such as `device.props` and `device.slots` before using them.

## Compatibility and updates

- Keep `id` stable and increment `version` for every change.
- Use a patch version for compatible fixes, a minor version for new compatible behavior, and a major version for breaking behavior or metadata changes.
- Preserve the current `apiVersion` unless the extension contract itself changes.
- Document timing, required logic properties, slot assumptions, and interactions in `description`.
- Exercise the plugin with every recommended device and test both stepping and Continue.
- Changes to metadata or code require regenerating `catalog.json`; its SHA-256 and byte size must match the submitted file.

## Pull request checklist

1. Add exactly one `plugins/<id>.cjs` file for a new plugin, or update one existing plugin.
2. Keep metadata and behavior in the same file and follow the single-file restrictions.
3. Run `bun install`, `bun run catalog`, `bun run validate`, `bun run typecheck`, and `bun run format:check`.
4. Commit both the `.cjs` file and generated `catalog.json`.
5. In the pull request, describe the emulated behavior, timing, recommended devices, and verification steps.
6. Address code review. Official catalog acceptance includes a human review of runtime behavior and security; static validation is only a format check.
