# IC10 Device Plugins

Curated single-file device behavior plugins for the [Stationeers IC10 VS Code extension](https://github.com/Stationeers-ic/vscode-ic10). Plugins run between IC10 debugger steps and can emulate timers, processing, slot changes, and other device behavior.

Catalog URL:

```text
https://raw.githubusercontent.com/Stationeers-ic/ic10-device-plugins/main/catalog.json
```

The official catalog is included by default in the environment editor's **Store** tab. Users can search the catalog, download a plugin into their project, and attach it to a device. Additional HTTPS catalogs can be added as custom repositories.

## Install a plugin manually

Copy a file from `plugins/` into your project and add its path to a device in `.ic.json`:

```json
{
	"id": 2,
	"PrefabName": "StructureFurnace",
	"plugins": ["plugins/activate-timeout.cjs"]
}
```

Debugging requires a trusted VS Code workspace. Plugins run in an isolated worker VM without filesystem, network, process, module-loading, timer, or dynamic-code capabilities. Device changes pass through a validated command boundary.

## Publish a plugin

Read [PUBLISHING.md](PUBLISHING.md). Each submission is exactly one readable, self-contained `.cjs` file with an embedded metadata block. Run:

```bash
bun install
bun run catalog
bun run validate
bun run typecheck
bun run format:check
```

`catalog.json` is generated and must be committed with the plugin. CI validates metadata, device prefabs, the single-file constraints, and the catalog hashes.

## Custom catalogs

A custom repository is an HTTPS URL to a `catalog.json` with this shape:

```json
{
	"schemaVersion": 1,
	"name": "My IC10 Plugins",
	"repository": "https://github.com/example/my-ic10-plugins",
	"plugins": [
		{
			"schemaVersion": 1,
			"apiVersion": 1,
			"id": "example-behavior",
			"version": "1.0.0",
			"name": { "en": "Example behavior" },
			"description": { "en": "Example description" },
			"authors": ["Example author"],
			"license": "MIT",
			"tags": ["example"],
			"recommendedDevices": ["StructureFurnace"],
			"file": "plugins/example-behavior.cjs",
			"sha256": "<64 lowercase hex characters>",
			"size": 2048
		}
	]
}
```

`file` is resolved relative to the catalog URL. The extension verifies `sha256` and the embedded metadata before saving the downloaded file. Fork this repository and run `bun run catalog` to produce a compatible catalog automatically.

## License

Plugin submissions use the license declared in their metadata. Repository tooling is licensed under [MIT](LICENSE).
