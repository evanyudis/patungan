export type Identity = { bg: string; ink: string };

const hues = [32, 78, 138, 178, 222, 268, 318, 358];

/** Equal-lightness identity colors. Background L 0.88 C 0.06, text L 0.42 C 0.06. */
export const identityPalette: Identity[] = hues.map((hue) => ({
  bg: `oklch(0.88 0.06 ${hue})`,
  ink: `oklch(0.42 0.06 ${hue})`,
}));

function hashId(id: string) {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) hash = (Math.imul(hash, 33) + id.charCodeAt(index)) >>> 0;
  return hash;
}

/** Deterministic colors for one bill. A hue is reused only after every hue is taken. */
export function identityMap(people: { id: string }[]): Map<string, Identity> {
  const used = new Set<number>();
  const map = new Map<string, Identity>();
  for (const person of people) {
    let slot = hashId(person.id) % identityPalette.length;
    if (used.size < identityPalette.length) {
      while (used.has(slot)) slot = (slot + 1) % identityPalette.length;
    }
    used.add(slot);
    map.set(person.id, identityPalette[slot]);
  }
  return map;
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const letters = parts.length === 1 ? parts[0].slice(0, 2) : `${parts[0][0]}${parts[parts.length - 1][0]}`;
  return letters.toLocaleUpperCase("id-ID");
}
