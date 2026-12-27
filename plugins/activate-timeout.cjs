/* ic10-plugin
{
  "schemaVersion": 1,
  "apiVersion": 1,
  "id": "activate-timeout",
  "version": "1.0.0",
  "name": {
    "en": "Activate Timeout",
    "ru": "Таймер Activate"
  },
  "description": {
    "en": "Resets Activate to zero ten seconds after it becomes active. Useful for testing timed device behavior while stepping through IC10.",
    "ru": "Сбрасывает Activate в ноль через десять секунд после активации. Помогает проверять временное поведение устройств при пошаговой отладке IC10."
  },
  "authors": ["Stationeers-ic contributors"],
  "license": "MIT",
  "tags": ["automation", "timer"],
  "recommendedDevices": ["StructureFurnace"],
  "homepage": "https://github.com/Stationeers-ic/ic10-device-plugins"
}
*/
module.exports = () => {
	let activatedAt;

	return {
		async tick({ device, now }) {
			const active = device.props?.forceRead("Activate") === 1;
			if (!active) {
				activatedAt = undefined;
				return;
			}

			activatedAt ??= now;
			if (now - activatedAt >= 10_000) {
				device.props?.forceWrite("Activate", 0);
				activatedAt = undefined;
			}
		},
	};
};
