// Let authors supply natural clauses. Only a validated, shuffled bank and
// indexes reach the player. Older indexed drafts still work during repair.
const key = line => line.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}\p{M}\u200c]+/gu, " ").trim();

function phrases(parts, end) {
  if (!Array.isArray(parts) || parts.length < 2 || parts.length > 8) return;
  const chunks = [];
  for (const part of parts) {
    if (typeof part !== "string" || !part.trim() || part.length > 160) return;
    const text = part.trim();
    if (chunks.length && /^[,:،؛;，]$/u.test(text)) chunks[chunks.length - 1] += text;
    else chunks.push(text);
  }
  if (chunks.at(-1)?.endsWith(end)) chunks[chunks.length - 1] = chunks.at(-1).slice(0, -1);
  // Split long phrases at whole words without changing what the learner says.
  while (chunks.length < 5) {
    const longest = Math.max(...chunks.map(chunk => chunk.length));
    if (longest <= 32 && chunks.length >= 3) break;
    const i = chunks.findIndex(chunk => chunk.length === longest);
    const at = [...chunks[i].matchAll(/\s+/gu)].map(match => match.index)
      .sort((a, b) => Math.abs(a - longest / 2) - Math.abs(b - longest / 2))[0];
    if (!at) break;
    chunks.splice(i, 1, chunks[i].slice(0, at), chunks[i].slice(at).trimStart());
  }
  return chunks;
}

export function compileReplyTiles(value) {
  if (!Array.isArray(value.answers) || !value.answers.length || value.answers.length > 3) return;
  const indexed = Array.isArray(value.tiles);
  if (indexed && value.tiles.length > 8) return;
  const used = new Set();
  const lines = new Set();
  const bank = new Set();
  const branches = [];
  // A nested second assignment is not a diagnostic branch for this reply.
  const diagnostic = value.repair && !Array.isArray(value.repair.answers) ? value.repair : undefined;
  for (const branch of [...value.answers, ...(diagnostic ? [diagnostic] : [])]) {
    if (!branch || typeof branch !== "object") return;
    const { chunks: supplied, order, ...feedback } = branch;
    if (indexed && (!Array.isArray(order) || order.length > 8 || order.some(i => !Number.isInteger(i) || i < 0) ||
      new Set(order).size !== order.length || supplied)) return;
    const chunks = phrases(indexed ? order.map(i => value.tiles[i]) : supplied, value.end);
    if (!chunks) return;
    if (indexed) order.forEach(i => used.add(i));
    const line = key(chunks.join(" "));
    // An optional diagnostic cannot use the same words as an accepted reply.
    if (lines.has(line) && branch === value.repair) break;
    lines.add(line);
    chunks.forEach(chunk => bank.add(chunk));
    branches.push({ chunks, feedback });
  }
  if (indexed) {
    const keys = new Set([...bank].map(key));
    for (const [i, tile] of value.tiles.entries()) {
      if (typeof tile !== "string") return;
      if (!used.has(i) && key(tile) && !keys.has(key(tile))) bank.add(tile);
    }
  }
  if (bank.size < 3 || bank.size > 8) return;
  const tiles = [...bank];
  // Use a repeatable order so a retry preserves the same buttons.
  let seed = [...lines].join("").length + 1;
  for (let i = 0; i < 32; i++) {
    for (let n = tiles.length - 1; n > 0; n--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const j = Math.floor(seed / 2 ** 32 * (n + 1));
      [tiles[n], tiles[j]] = [tiles[j], tiles[n]];
    }
    const answers = branches.map(({ chunks, feedback }) => ({
      ...feedback, order: chunks.map(part => tiles.indexOf(part)),
    }));
    const repair = answers.length > value.answers.length ? answers.pop() : undefined;
    if (answers.every(({ order }) => order.some((index, p) => p && order[p - 1] > index))) {
      return { ...value, tiles, answers, repair };
    }
  }
}
