/* ic10-plugin
{
  "schemaVersion": 1,
  "apiVersion": 1,
  "id": "recycler-processing",
  "version": "1.0.0",
  "name": {
    "en": "Recycler Processing",
    "ru": "Переработка в утилизаторе"
  },
  "description": {
    "en": "Recycles supported starter items into fractional materials, returning half of print recipes and full furnace recipes. Emits composition-preserving Reagent Mix at 50 units or after three idle seconds.",
    "ru": "Разбирает поддерживаемые предметы в дробные материалы: 50% print-рецептов и полные furnace-рецепты. Выдаёт Reagent Mix с составом при 50 единицах или после трёх секунд простоя."
  },
  "authors": ["Stationeers-ic contributors"],
  "license": "MIT",
  "tags": ["recycler", "recycling", "reagent-mix"],
  "recommendedDevices": ["StructureRecycler"],
  "homepage": "https://github.com/Stationeers-ic/ic10-device-plugins"
}
*/
const IRON = -666742878;
const COPPER = -1172078909;
const GOLD = -409226641;
const SILVER = 687283565;
const LEAD = -2002530571;
const NICKEL = 556601662;
const SILICON = -1195893171;
const CARBON = 1582746610;
const HYDROCARBON = 2003628602;
const STEEL = 1331613335;
const ELECTRUM = 478264742;
const SOLDER = -1206542381;
const RECIPES = {
	"-1301215609": { [IRON]: 1 },
	"-404336834": { [COPPER]: 1 },
	226410516: { [GOLD]: 1 },
	"-929742000": { [SILVER]: 1 },
	2134647745: { [LEAD]: 1 },
	"-1406385572": { [NICKEL]: 1 },
	"-290196476": { [SILICON]: 1 },
	"-654790771": { [IRON]: 0.75, [CARBON]: 0.25 },
	502280180: { [GOLD]: 0.5, [SILVER]: 0.5 },
	"-82508479": { [IRON]: 0.5, [LEAD]: 0.5 },
	1758427767: { [IRON]: 1 },
	"-707307845": { [COPPER]: 1 },
	"-1348105509": { [GOLD]: 1 },
	"-916518678": { [SILVER]: 1 },
	"-190236170": { [LEAD]: 1 },
	1830218956: { [NICKEL]: 1 },
	1103972403: { [SILICON]: 1 },
	1724793494: { [HYDROCARBON]: 1 },
	252561409: { [CARBON]: 1 },
	"-487378546": { [IRON]: 0.5 },
	1225836666: { [IRON]: 2 },
	38555961: { [STEEL]: 0.25 },
	"-1448105779": { [STEEL]: 1 },
	"-98995857": { [IRON]: 10, [COPPER]: 2.5 },
	"-466050668": { [COPPER]: 0.25 },
	"-744098481": { [GOLD]: 5, [STEEL]: 2, [ELECTRUM]: 2.5, [SOLDER]: 1 },
	1406656973: { [GOLD]: 10, [COPPER]: 10, [STEEL]: 10 },
};

module.exports = () => {
	let store = {};
	let imports = 0;
	let exports = 0;
	let lastInput = 0;
	const total = () => Object.values(store).reduce((sum, value) => sum + value, 0);
	const write = (device, name, value) => {
		if (device.props?.forceRead(name) !== undefined) device.props.forceWrite(name, value);
	};

	return {
		tick({ device, now, createItem }) {
			if (device.props?.forceRead("ClearMemory") === 1) {
				imports = 0;
				exports = 0;
				write(device, "ClearMemory", 0);
			}
			const input = device.slots?.getSlot(0);
			const output = device.slots?.getSlot(1);
			const powered = device.props?.forceRead("On") === 1;
			const active = powered && device.props?.forceRead("Activate") === 1;
			if (active && input?.hasItem()) {
				const item = input.getItem();
				const recipe = RECIPES[item.hash];
				if (!recipe) write(device, "Error", 1);
				else {
					for (const [hash, amount] of Object.entries(recipe)) {
						store[hash] = (store[hash] ?? 0) + amount * item.count;
					}
					input.removeItem();
					imports++;
					lastInput = now;
					write(device, "Error", 0);
				}
			}

			const amount = total();
			if (powered && output && amount >= 1 && (amount >= 50 || (amount > 0 && now - lastInput >= 3000))) {
				if (output.hasItem()) write(device, "Error", 1);
				else {
					const units = Math.min(50, Math.floor(amount));
					const item = createItem("ItemReagentMix", units);
					const factor = units / amount;
					for (const [hash, value] of Object.entries(store)) item.setReagent(Number(hash), value * factor);
					output.putItem(item);
					if (amount <= 50) store = {};
					else {
						for (const hash of Object.keys(store)) store[hash] -= store[hash] * factor;
					}
					exports++;
					write(device, "Error", 0);
				}
			}
			write(device, "Reagents", total());
			write(device, "RequiredPower", powered ? 100 : 0);
			write(device, "ImportCount", imports);
			write(device, "ExportCount", exports);
		},
	};
};
