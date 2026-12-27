/* ic10-plugin
{
  "schemaVersion": 1,
  "apiVersion": 1,
  "id": "electronics-printer-fabrication",
  "version": "1.0.0",
  "name": {
    "en": "Electronics Printer Fabrication",
    "ru": "Производство в принтере электроники"
  },
  "description": {
    "en": "Fabricates Cable Coil, IC10, and Station Battery recipes selected by RecipeHash. Includes reagent storage, completion, repeated production, and purge. Printer memory opcodes are not modeled.",
    "ru": "Производит Cable Coil, IC10 и Station Battery по RecipeHash. Поддерживает реагенты, прогресс, повторное производство и выгрузку. Команды printer memory не моделируются."
  },
  "authors": ["Stationeers-ic contributors"],
  "license": "MIT",
  "tags": ["electronics", "printer", "fabrication"],
  "recommendedDevices": ["StructureElectronicsPrinter"],
  "homepage": "https://github.com/Stationeers-ic/ic10-device-plugins"
}
*/
const RECIPES = {
	"-466050668": { name: "ItemCableCoil", time: 1000, energy: 100, stack: 50, materials: { "-1172078909": 0.5 } },
	"-744098481": {
		name: "ItemIntegratedCircuit10",
		time: 40000,
		energy: 4000,
		stack: 1,
		materials: { "-409226641": 10, 1331613335: 4, 478264742: 5, "-1206542381": 2 },
	},
	1406656973: {
		name: "ItemKitBattery",
		time: 120000,
		energy: 12000,
		stack: 1,
		materials: { "-409226641": 20, "-1172078909": 20, 1331613335: 20 },
	},
};
const INGOTS = {
	"-404336834": { reagent: -1172078909, value: 1, name: "ItemCopperIngot", stack: 500 },
	226410516: { reagent: -409226641, value: 1, name: "ItemGoldIngot", stack: 500 },
	"-654790771": { reagent: 1331613335, value: 1, name: "ItemSteelIngot", stack: 500 },
	502280180: { reagent: 478264742, value: 1, name: "ItemElectrumIngot", stack: 500 },
	"-82508479": { reagent: -1206542381, value: 1, name: "ItemSolderIngot", stack: 500 },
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
