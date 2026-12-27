# IC10 Device Plugins

Curated single-file device behavior plugins for the [Stationeers IC10 VS Code extension](https://github.com/Stationeers-ic/vscode-ic10). Plugins run between IC10 debugger steps and can emulate timers, processing, slot changes, and other device behavior.

Catalog URL:

```text
https://raw.githubusercontent.com/Stationeers-ic/ic10-device-plugins/main/catalog.json
```

The official catalog is included by default in the environment editor's **Store** tab. Users can search the catalog, download a plugin into their project, and attach it to a device. Additional HTTPS catalogs can be added as custom repositories.

## Available game behaviors

| Plugin                            | Device                        | Initial behavior                                                                                                    |
| --------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `arc-furnace-smelting`            | `StructureArcFurnace`         | Eight basic ores with recipe-specific time and power, export blocking, and counters.                                |
| `autolathe-fabrication`           | `StructureAutolathe`          | Iron Sheets/Frames, Steel Sheets/Frames, and Arc Furnace Kit through `RecipeHash`, reagents, completion, and purge. |
| `gas-filtration`                  | `StructureFiltration`         | Seven gas types, two filters, pressure-differential throughput, filtered/waste outputs, and filter wear.            |
| `electronics-printer-fabrication` | `StructureElectronicsPrinter` | Cable Coil, Integrated Circuit (IC10), and Station Battery with reagent storage and completion.                     |
| `recycler-processing`             | `StructureRecycler`           | Half print-recipe returns, full furnace recipes, fractional material storage, and timed Reagent Mix output.         |
| `centrifuge-processing`           | `StructureCentrifuge`         | Reagent Mix separation, spin-up/down, 400-unit capacity, fractional remainders, and open-lid draining.              |

Recipe values and mechanics are based on the [Arc Furnace](https://stationeers-wiki.com/Arc_Furnace), [Autolathe](https://stationeers-wiki.com/Autolathe), [Filtration](https://stationeers-wiki.com/Filtration), [Electronics Printer](https://stationeers-wiki.com/Electronics_Printer), and [recycling/centrifuge guide](https://stationeers.de/en/knowledge/guides/recycling-und-zentrifuge).

The initial recipe tables intentionally contain only the documented starter entries. Smelting gas byproducts, Furnace alloy temperature/pressure windows, and printer memory opcodes are not modeled. Filtration updates virtual logic gas parcels with a fixed 10 L volume rather than real pipe atmospheres. Dirty Ore without a saved composition uses a deterministic ore cycle because planet weighting is unavailable.

Reagent Mix preserves fractional per-stack composition through environment serialization and plugin snapshots, enabling the chain `Recycler → Centrifuge → Arc Furnace` without losing its material ratios.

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
