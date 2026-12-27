/* ic10-plugin
{
  "schemaVersion": 1,
  "apiVersion": 1,
  "id": "gas-filtration",
  "version": "1.0.0",
  "name": {
    "en": "Gas Filtration",
    "ru": "Фильтрация газов"
  },
  "description": {
    "en": "Separates seven logic gas types through two filters with pressure-differential throughput and filter wear. Uses virtual 10 L gas parcels; real pipe atmospheres are not changed.",
    "ru": "Разделяет семь типов logic-газов двумя фильтрами с учётом перепада давления и износа. Использует виртуальные объёмы 10 л; реальная атмосфера труб не изменяется."
  },
  "authors": ["Stationeers-ic contributors"],
  "license": "MIT",
  "tags": ["filtration", "gas", "atmosphere"],
  "recommendedDevices": ["StructureFiltration"],
  "homepage": "https://github.com/Stationeers-ic/ic10-device-plugins"
}
*/
const R = 8.314462618;
const VOLUME = 10;
const GASES = ["Oxygen", "CarbonDioxide", "Nitrogen", "Pollutant", "Volatiles", "Water", "NitrousOxide"];
const FILTERS = {
	"-721824748": { gas: "Oxygen" },
	"-1055451111": { gas: "Oxygen", infinite: true },
	1635000764: { gas: "CarbonDioxide" },
	"-185568964": { gas: "CarbonDioxide", infinite: true },
	632853248: { gas: "Nitrogen" },
	152751131: { gas: "Nitrogen", infinite: true },
	1915566057: { gas: "Pollutant" },
	"-503738105": { gas: "Pollutant", infinite: true },
	15011598: { gas: "Volatiles" },
	"-1916176068": { gas: "Volatiles", infinite: true },
	"-1993197973": { gas: "Water" },
	"-1678456554": { gas: "Water", infinite: true },
	"-1247674305": { gas: "NitrousOxide" },
	"-123934842": { gas: "NitrousOxide", infinite: true },
};

module.exports = () => {
	let elapsed = 0;
	const read = (device, name) => device.props?.forceRead(name) ?? 0;
	const write = (device, name, value) => {
		if (device.props?.forceRead(name) !== undefined) device.props.forceWrite(name, value);
	};
	const state = (device, suffix) => {
		const temperature = Math.max(1, read(device, `Temperature${suffix}`));
		const pressure = Math.max(0, read(device, `Pressure${suffix}`));
		let total = Math.max(0, read(device, `TotalMoles${suffix}`));
		if (total === 0 && pressure > 0) total = (pressure * VOLUME) / (R * temperature);
		const amounts = {};
		let ratioTotal = 0;
		for (const gas of GASES) ratioTotal += Math.max(0, read(device, `Ratio${gas}${suffix}`));
		for (const gas of GASES) {
			amounts[gas] =
				ratioTotal > 0 ? (Math.max(0, read(device, `Ratio${gas}${suffix}`)) / ratioTotal) * total : 0;
		}
		return { suffix, temperature, total, amounts };
	};
	const update = (device, gasState) => {
		const { suffix, temperature, total, amounts } = gasState;
		write(device, `TotalMoles${suffix}`, total);
		write(device, `Pressure${suffix}`, total > 0 ? (total * R * temperature) / VOLUME : 0);
		write(device, `Temperature${suffix}`, temperature);
		for (const gas of GASES) write(device, `Ratio${gas}${suffix}`, total > 0 ? (amounts[gas] ?? 0) / total : 0);
	};

	return {
		tick({ device, deltaMs }) {
			if (device.props?.forceRead("On") !== 1) {
				elapsed = 0;
				write(device, "Mode", 0);
				write(device, "RequiredPower", 0);
				return;
			}
			elapsed += Math.max(0, deltaMs);
			if (elapsed < 500) {
				write(device, "RequiredPower", 10);
				return;
			}
			const ticks = Math.floor(elapsed / 500);
			elapsed %= 500;
			const input = state(device, "Input");
			if (input.total <= 0) {
				write(device, "Mode", 0);
				write(device, "RequiredPower", 10);
				return;
			}
			const output = state(device, "Output");
			const waste = state(device, "Output2");
			const activeFilters = [];
			const gases = new Set();
			for (const index of [0, 1]) {
				const slot = device.slots?.getSlot(index);
				const item = slot?.getItem();
				const filter = item && FILTERS[item.hash];
				if (!filter || item.count <= 0 || gases.has(filter.gas)) continue;
				gases.add(filter.gas);
				activeFilters.push({ slot, item, filter });
			}

			const inputMPa = read(device, "PressureInput") / 1000;
			const highestOutput = Math.max(read(device, "PressureOutput"), read(device, "PressureOutput2")) / 1000;
			const throughput = 10 + Math.max(0, inputMPa - highestOutput) * 3.16885;
			const molesPerTick = (throughput * 1000) / (R * input.temperature);
			const processed = Math.min(input.total, Math.max(0, molesPerTick * ticks));
			let filtered = 0;
			const removed = {};
			for (const gas of GASES) {
				const fraction = input.total > 0 ? (input.amounts[gas] ?? 0) / input.total : 0;
				const amount = processed * fraction;
				removed[gas] = amount;
				input.amounts[gas] -= amount;
				if (gases.has(gas)) filtered += amount;
			}
			input.total -= processed;
			for (const gas of GASES) {
				const target = gases.has(gas) ? output : waste;
				target.amounts[gas] = (target.amounts[gas] ?? 0) + removed[gas];
				target.total += removed[gas];
			}
			if (output.total > 0 && output.temperature <= 1) output.temperature = input.temperature;
			if (waste.total > 0 && waste.temperature <= 1) waste.temperature = input.temperature;

			for (const { slot, item, filter } of activeFilters) {
				if (!filter.infinite && removed[filter.gas] > 0) slot.removeItem(Math.min(item.count, ticks));
			}
			update(device, input);
			update(device, output);
			update(device, waste);
			write(device, "Ratio", processed > 0 ? filtered / processed : 0);
			write(device, "Mode", processed > 0 ? 1 : 0);
			write(device, "RequiredPower", Math.min(110, 10 + throughput - 10));
		},
	};
};
