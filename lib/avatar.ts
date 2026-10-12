const pairs = [
  { bg: "#FDE68A", ink: "#713F12" },
  { bg: "#FBCFE8", ink: "#831843" },
  { bg: "#BFDBFE", ink: "#1E3A8A" },
  { bg: "#BBF7D0", ink: "#14532D" },
  { bg: "#DDD6FE", ink: "#4C1D95" },
  { bg: "#FED7AA", ink: "#7C2D12" },
  { bg: "#A5F3FC", ink: "#155E75" },
  { bg: "#FECACA", ink: "#7F1D1D" },
] as const;

export function avatarPair(name: string) {
  let hash = 0;
  const key = name.trim().toLowerCase();
  for (let index = 0; index < key.length; index += 1) hash = (Math.imul(hash, 33) + key.charCodeAt(index)) >>> 0;
  return pairs[hash % pairs.length];
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const letters = parts.length === 1 ? parts[0].slice(0, 2) : `${parts[0][0]}${parts[parts.length - 1][0]}`;
  return letters.toLocaleUpperCase("id-ID");
}
