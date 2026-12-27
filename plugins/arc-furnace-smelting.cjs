/* ic10-plugin
{
  "schemaVersion": 1,
  "apiVersion": 1,
  "id": "arc-furnace-smelting",
  "version": "1.0.0",
  "name": {
    "en": "Arc Furnace Smelting",
    "ru": "Плавка в дуговой печи"
  },
  "description": {
    "en": "Smelts eight basic ores one unit at a time using wiki-based recipe times and power. Handles blocked exports and counters. Smelting gas byproducts are not modeled.",
    "ru": "Плавит восемь базовых руд по одной единице со временем и энергией из wiki. Обрабатывает занятый выход и счётчики. Побочные газы плавки не моделируются."
  },
  "authors": ["Stationeers-ic contributors"],
  "license": "MIT",
  "tags": ["arc-furnace", "smelting", "ore"],
  "recommendedDevices": ["StructureArcFurnace"],
  "homepage": "https://github.com/Stationeers-ic/ic10-device-plugins"
}
*/
const RECIPES = {
	1724793494: { output: "ItemCharcoal", hash: 252561409, time: 1000, power: 500, stack: 50, reagent: 2003628602 },
	1758427767: { output: "ItemIronIngot", hash: -1301215609, time: 1000, power: 200, stack: 500, reagent: -666742878 },
	"-707307845": {
		output: "ItemCopperIngot",
		hash: -404336834,
		time: 3000,
		power: 500 / 3,
		stack: 500,
		reagent: -1172078909,
	},
	"-1348105509": {
		output: "ItemGoldIngot",
		hash: 226410516,
		time: 6000,
		power: 2000 / 6,
		stack: 500,
		reagent: -409226641,
	},
	"-916518678": {
		output: "ItemSilverIngot",
		hash: -929742000,
		time: 5000,
		power: 200,
		stack: 500,
		reagent: 687283565,
	},
	"-190236170": {
		output: "ItemLeadIngot",
		hash: 2134647745,
		time: 5000,
		power: 200,
		stack: 500,
		reagent: -2002530571,
	},
	1830218956: {
		output: "ItemNickelIngot",
		hash: -1406385572,
		time: 5000,
		power: 200,
		stack: 500,
		reagent: 556601662,
	},
	1103972403: {
		output: "ItemSiliconIngot",
		hash: -290196476,
		time: 3000,
		power: 100 / 3,
		stack: 500,
		reagent: -1195893171,
	},
};
const BY_REAGENT = Object.fromEntries(Object.values(RECIPES).map((recipe) => [recipe.reagent, recipe]));

module.exports = () => {
	let inputHash;
	let elapsed = 0;
	let processed = 0;
	let imports = 0;
	let exports = 0;

	const write = (device, name, value) => {
		if (device.props?.forceRead(name) !== undefined) device.props.forceWrite(name, value);
	};

	return {
		tick({ device, deltaMs, createItem }) {
			if (device.props?.forceRead("ClearMemory") === 1) {
				imports = 0;
				exports = 0;
				write(device, "ClearMemory", 0);
			}
			write(device, "ImportCount", imports);
			write(device, "ExportCount", exports);

			const input = device.slots?.getSlot(0);
			const output = device.slots?.getSlot(1);
			const item = input?.getItem();
			const active = device.props?.forceRead("On") === 1 && device.props?.forceRead("Activate") === 1;
			if (!active) {
				write(device, "Idle", 1);
				write(device, "RequiredPower", 0);
				return;
			}
			if (!item || !output) {
				inputHash = undefined;
				elapsed = 0;
				write(device, "Idle", 1);
				write(device, "RequiredPower", 5);
				write(device, "Error", 0);
				return;
			}

			let recipe = RECIPES[item.hash];
			if (item.hash === -1641500434) {
				const composition = item.getReagents();
				const hashes = Object.keys(composition).filter((hash) => composition[hash] > 0);
				if (hashes.length === 1) recipe = BY_REAGENT[hashes[0]];
			}
			if (!recipe) {
				write(device, "Error", 1);
				write(device, "Idle", 1);
				return;
			}
			if (inputHash !== item.hash) {
				inputHash = item.hash;
				elapsed = 0;
			}
			write(device, "Error", 0);
			write(device, "RecipeHash", recipe.hash);
			write(device, "Reagents", processed);
			write(device, "RequiredPower", recipe.power);
			write(device, "Idle", 0);
			if (elapsed < recipe.time) elapsed = Math.min(recipe.time, elapsed + Math.max(0, deltaMs));
			if (elapsed < recipe.time) return;

			const existing = output.getItem();
			if (existing && (existing.hash !== recipe.hash || existing.count >= recipe.stack)) {
				write(device, "Error", 1);
				return;
			}
			input.removeItem(1);
			imports++;
			if (existing) output.addItem(1);
			else output.putItem(createItem(recipe.output, 1));
			exports++;
			processed++;
			elapsed = 0;
			write(device, "ImportCount", imports);
			write(device, "ExportCount", exports);
			write(device, "Reagents", processed);
		},
	};
};
