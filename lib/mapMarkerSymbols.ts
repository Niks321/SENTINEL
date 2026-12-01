export const MAP_MARKER_SYMBOLS: Record<string, string> = {
  location: '\u{1F4CD}',
  danger: '\u26A0\uFE0F',
  evacuation: '\u{1F3E0}',
  police: '\u{1F693}',
  fire: '\u{1F692}',
  mdrrmo: '\u{1F6DF}',
  hospital: '\u{1F3E5}',
  vulnerable: '\u{1F198}',
  vulnerableOlderAdult: '\u{1F9D3}',
  vulnerableChild: '\u{1F9D2}',
  vulnerableDisability: '\u267F',
  vulnerablePregnant: '\u{1F930}',
  vulnerableMedical: '\u{1FA7A}',
  citizen: '\u{1F464}',
  distress: '\u{1F6A8}',
  route: '\u{1F6E3}\uFE0F',
};

export function getVulnerableMarkerSymbol(label?: string) {
  const value = (label || '').toLowerCase();
  if (value.includes('pregnan')) return MAP_MARKER_SYMBOLS.vulnerablePregnant;
  if (value.includes('child') || value.includes('infant')) return MAP_MARKER_SYMBOLS.vulnerableChild;
  if (value.includes('disabil') || value.includes('pwd') || value.includes('mobil')) return MAP_MARKER_SYMBOLS.vulnerableDisability;
  if (value.includes('senior') || value.includes('older') || value.includes('elder')) return MAP_MARKER_SYMBOLS.vulnerableOlderAdult;
  if (value.includes('medical') || value.includes('health')) return MAP_MARKER_SYMBOLS.vulnerableMedical;
  return MAP_MARKER_SYMBOLS.vulnerable;
}
