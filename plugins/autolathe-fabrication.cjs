/* ic10-plugin
{
  "schemaVersion": 1,
  "apiVersion": 1,
  "id": "autolathe-fabrication",
  "version": "1.0.0",
  "name": {
    "en": "Autolathe Fabrication",
    "ru": "Производство в автотокарном станке"
  },
  "description": {
    "en": "Fabricates five starter recipes selected by RecipeHash. Imports ingots as reagents, tracks completion, repeats while active, and purges materials. Printer memory opcodes are not modeled.",
    "ru": "Производит пять начальных рецептов по RecipeHash. Принимает слитки как реагенты, показывает прогресс, повторяет производство и выгружает материалы. Команды printer memory не моделируются."
  },
  "authors": ["Stationeers-ic contributors"],
  "license": "MIT",
  "tags": ["autolathe", "fabrication", "printer"],
  "recommendedDevices": ["StructureAutolathe"],
  "homepage": "https://github.com/Stationeers-ic/ic10-device-plugins"
}
*/
const RECIPES = {
	"-487378546": { name: "ItemIronSheets", time: 1000, energy: 200, stack: 50, materials: { "-666742878": 1 } },
	1225836666: { name: "ItemIronFrames", time: 4000, energy: 200, stack: 30, materials: { "-666742878": 4 } },
	38555961: { name: "ItemSteelSheets", time: 3000, energy: 500, stack: 50, materials: { 1331613335: 0.5 } },
	"-1448105779": { name: "ItemSteelFrames", time: 7000, energy: 800, stack: 30, materials: { 1331613335: 2 } },
	"-98995857": {
		name: "ItemKitArcFurnace",
		time: 60000,
		energy: 6000,
		stack: 1,
		materials: { "-666742878": 20, "-1172078909": 5 },
	},
};
const INGOTS = {
	"-1301215609": { reagent: -666742878, value: 1, name: "ItemIronIngot", stack: 500 },
	"-654790771": { reagent: 1331613335, value: 1, name: "ItemSteelIngot", stack: 500 },
	"-404336834": { reagent: -1172078909, value: 1, name: "ItemCopperIngot", stack: 500 },
};

module.exports = () => {
	const store = {};
	let job;
	let imports = 0;
	let exports = 0;
	const total = () => Object.values(store).reduce((sum, value) => sum + value, 0);
	const write = (device, name, value) => {
		if (device.props?.forceRead(name) !== undefined) device.props.forceWrite(name, value);
	};
	const mirror = (device) => {
		for (const ingot of Object.values(INGOTS)) device.reagents?.set(ingot.reagent, store[ingot.reagent] ?? 0);
		write(device, "Reagents", total());
	};
	const canAfford = (recipe) =>
		Object.entries(recipe.materials).every(([hash, amount]) => (store[hash] ?? 0) >= amount);
	const consume = (recipe, direction) => {
		for (const [hash, amount] of Object.entries(recipe.materials))
			store[hash] = (store[hash] ?? 0) - direction * amount;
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
			const opened = device.props?.forceRead("Open") === 1;
			const powered = device.props?.forceRead("On") === 1;
			if (!opened && input?.hasItem()) {
				const item = input.getItem();
				const ingot = INGOTS[item.hash];
				if (!ingot) write(device, "Error", 1);
				else {
					store[ingot.reagent] = (store[ingot.reagent] ?? 0) + item.count * ingot.value;
					input.removeItem();
					imports++;
					write(device, "ImportCount", imports);
					write(device, "Error", 0);
				}
			}

			if (opened && powered && output) {
				const entry = Object.entries(INGOTS).find(([, ingot]) => (store[ingot.reagent] ?? 0) >= ingot.value);
				if (entry && !output.hasItem()) {
					const ingot = entry[1];
					const amount = Math.min(ingot.stack, Math.floor(store[ingot.reagent] / ingot.value));
					store[ingot.reagent] -= amount * ingot.value;
					output.putItem(createItem(ingot.name, amount));
					exports++;
					write(device, "ExportCount", exports);
				}
			}

			const selected = device.props?.forceRead("RecipeHash") ?? 0;
			const recipe = RECIPES[selected];
			if (job && selected !== job.hash) {
				if (!job.ready) consume(job.recipe, -1);
				job = undefined;
			}
			if (!recipe) {
				if (selected !== 0) write(device, "Error", 1);
				write(device, "CompletionRatio", 0);
				mirror(device);
				return;
			}
			const active = powered && device.props?.forceRead("Activate") === 1 && !opened;
			if (!active) {
				write(device, "RequiredPower", powered ? 100 : 0);
				mirror(device);
				return;
			}
			if (!job && canAfford(recipe)) {
				consume(recipe, 1);
				job = { hash: selected, recipe, elapsed: 0, ready: false };
			}
			if (!job) {
				write(device, "CompletionRatio", 0);
				write(device, "RequiredPower", 100);
				mirror(device);
				return;
			}

			write(device, "RequiredPower", 100 + job.recipe.energy / (job.recipe.time / 1000));
			if (!job.ready) {
				job.elapsed = Math.min(job.recipe.time, job.elapsed + Math.max(0, deltaMs));
				job.ready = job.elapsed >= job.recipe.time;
			}
			write(device, "CompletionRatio", Math.min(1, job.elapsed / job.recipe.time));
			if (job.ready && output) {
				const existing = output.getItem();
				if (existing && (existing.hash !== job.hash || existing.count >= job.recipe.stack))
					write(device, "Error", 1);
				else {
					if (existing) output.addItem(1);
					else output.putItem(createItem(job.recipe.name, 1));
					exports++;
					job = undefined;
					write(device, "ExportCount", exports);
					write(device, "Error", 0);
				}
			}
			mirror(device);
		},
	};
};
