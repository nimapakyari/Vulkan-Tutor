export function readModelJsonObject(text, limit) {
  const response = text.trimStart().replace(/^`{3}(?:json)?[ \t]*\r?\n/i, "");
  if (response[0] !== "{") return;
  let depth = 0;
  let quoted = false;
  for (let index = 0; index < Math.min(response.length, limit); index++) {
    const char = response[index];
    if (quoted && char === "\\") index++;
    else if (char === '"') quoted = !quoted;
    else if (!quoted && char === "{") depth++;
    else if (!quoted && char === "}" && --depth === 0) return response.slice(0, index + 1);
  }
}
