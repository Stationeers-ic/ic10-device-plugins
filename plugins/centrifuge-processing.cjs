/* ic10-plugin
{
  "schemaVersion": 1,
  "apiVersion": 1,
  "id": "centrifuge-processing",
  "version": "1.0.0",
  "name": {
    "en": "Centrifuge Processing",
    "ru": "Разделение в центрифуге"
  },
  "description": {
    "en": "Separates Reagent Mix composition with 100 RPM spin-up, 400-unit capacity, and open-lid draining. Dirty Ore without composition uses a deterministic ore cycle; planet weighting is unavailable.",
    "ru": "Разделяет состав Reagent Mix с разгоном до 100 RPM, ёмкостью 400 и выгрузкой при открытой крышке. Dirty Ore без состава использует детерминированный цикл руд; параметры планеты недоступны."
  },
  "authors": ["Stationeers-ic contributors"],
  "license": "MIT",
  "tags": ["centrifuge", "recycling", "ore"],
  "recommendedDevices": ["StructureCentrifuge"],
  "homepage": "https://github.com/Stationeers-ic/ic10-device-plugins"
}
*/
const BASE = {
	"-666742878": { name: "ItemIronOre", hash: 1758427767 },
	"-1172078909": { name: "ItemCopperOre", hash: -707307845 },
	"-409226641": { name: "ItemGoldOre", hash: -1348105509 },
	687283565: { name: "ItemSilverOre", hash: -916518678 },
	"-2002530571": { name: "ItemLeadOre", hash: -190236170 },
	556601662: { name: "ItemNickelOre", hash: 1830218956 },
	"-1195893171": { name: "ItemSiliconOre", hash: 1103972403 },
	1702246124: { name: "ItemCobaltOre", hash: -983091249 },
	"-208860272": { name: "ItemUraniumOre", hash: -1516581844 },
	1582746610: { name: "ItemCharcoal", hash: 252561409 },
	2003628602: { name: "ItemCoalOre", hash: 1724793494 },
	925270362: { name: "ItemBiomass", hash: -831480639 },
};
const ORES = {
	1758427767: -666742878,
	"-707307845": -1172078909,
	"-1348105509": -409226641,
	"-916518678": 687283565,
	"-190236170": -2002530571,
	1830218956: 556601662,
	1103972403: -1195893171,
	"-983091249": 1702246124,
	"-1516581844": -208860272,
	252561409: 1582746610,
	1724793494: 2003628602,
	"-831480639": 925270362,
};
const ALLOYS = {
	1331613335: { "-666742878": 0.75, 1582746610: 0.25 },
	478264742: { "-409226641": 0.5, 687283565: 0.5 },
	"-1206542381": { "-666742878": 0.5, "-2002530571": 0.5 },
};
const DIRTY_CYCLE = Object.keys(BASE).slice(0, 9).map(Number);

module.exports = () => {
	let store = {};
	let pending;
	let rpm = 0;
	let dirtyIndex = 0;
	let imports = 0;
	let exports = 0;
	const sum = (value) => Object.values(value).reduce((total, amount) => total + amount, 0);
	const total = () => sum(store) + (pending ? sum(pending.materials) : 0);
	const write = (device, name, value) => {
		if (device.props?.forceRead(name) !== undefined) device.props.forceWrite(name, value);
	};
	const add = (materials) => {
		for (const [hash, amount] of Object.entries(materials)) store[hash] = (store[hash] ?? 0) + amount;
	};

	return {
		tick({ device, deltaMs, createItem }) {
			if (device.props?.forceRead("ClearMemory") === 1) {
				imports = 0;
				exports = 0;
				write(device, "ClearMemory", 0);
			}
			const input = device.slots?.getSlot(0);
			const output = device.slots?.getSlot(1);
			const powered = device.props?.forceRead("On") === 1;
			const opened = device.props?.forceRead("Open") === 1;
			const seconds = Math.max(0, deltaMs) / 1000;
			if (powered && !opened) rpm = Math.min(100, rpm + seconds);
			else rpm = Math.max(0, rpm - seconds * 3);

			if (powered && !opened && !pending && input?.hasItem() && total() < 400) {
				const item = input.getItem();
				let materials;
				let duration = 3000 * item.count;
				if (item.hash === -1641500434) {
					const composition = item.getReagents();
					if (sum(composition) > 0) materials = { ...composition };
					duration = 18000 * item.count;
				} else if (item.hash === -1234745580) {
					const composition = item.getReagents();
					materials =
						sum(composition) > 0
							? { ...composition }
							: { [DIRTY_CYCLE[dirtyIndex++ % DIRTY_CYCLE.length]]: item.count };
					duration = 18000 * item.count;
				} else if (ORES[item.hash] !== undefined) materials = { [ORES[item.hash]]: item.count };
				if (!materials) write(device, "Error", 1);
				else {
					pending = { materials, elapsed: 0, duration };
					input.removeItem();
					imports++;
					write(device, "Error", 0);
				}
			}
			if (powered && !opened && pending) {
				pending.elapsed += deltaMs * (rpm / 100);
				if (pending.elapsed >= pending.duration) {
					add(pending.materials);
					pending = undefined;
				}
			}

			if (powered && opened && rpm === 0 && output && !output.hasItem()) {
				const entry = Object.entries(store).find(([, amount]) => amount >= 1);
				if (entry) {
					const hash = Number(entry[0]);
					const units = Math.min(50, Math.floor(entry[1]));
					if (BASE[hash]) output.putItem(createItem(BASE[hash].name, units));
					else if (ALLOYS[hash]) {
						const item = createItem("ItemReagentMix", units);
						for (const [base, ratio] of Object.entries(ALLOYS[hash]))
							item.setReagent(Number(base), units * ratio);
						output.putItem(item);
					} else {
						write(device, "Error", 1);
						write(device, "Reagents", total());
						return;
					}
					store[hash] -= units;
					if (store[hash] <= 0) delete store[hash];
					exports++;
					write(device, "Error", 0);
				}
			}
			if (total() >= 400) write(device, "Error", 1);
			write(device, "Reagents", total());
			write(device, "RequiredPower", powered ? 100 : 0);
			write(device, "ImportCount", imports);
			write(device, "ExportCount", exports);
		},
	};
};
