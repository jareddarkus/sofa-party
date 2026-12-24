// What can be changed from the ⚙ panel on the TV, remembered on this computer.
const DEFAULTS = { music: 7, sfx: 8, chess3d: false, creatures: false, spanish: false, night: false, song: '', tabler: false };
const stored = () => { try { return JSON.parse(globalThis.localStorage?.getItem('sofa-settings')) ?? {}; } catch { return {}; } };
export const settings = { ...DEFAULTS, ...stored() };
export function change(key, value) {
  settings[key] = value;
  try { localStorage.setItem('sofa-settings', JSON.stringify(settings)); } catch { /* private window */ }
}
