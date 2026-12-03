// Coordinates belong to the bundled 18-column board, with four continuous rails.
export const breadboardColumns = 18;
export const breadboardPitch = .29;
export const breadboardRows = [
  ["tn", -1.60], ["tp", -1.34], ["a", -1.03], ["b", -.83], ["c", -.63], ["d", -.43], ["e", -.23],
  ["f", .23], ["g", .43], ["h", .63], ["i", .83], ["j", 1.03], ["bp", 1.34], ["bn", 1.60],
] as const;
export const breadboardTop = .14;

export function breadboardSocket(id: string) {
  const match = /^(tn|tp|bp|bn|[a-j])(\d{1,2})$/.exec(id);
  if (!match) return null;
  const column = Number(match[2]);
  if (column < 1 || column > breadboardColumns || String(column) !== match[2]) return null;
  const row = match[1];
  const z = breadboardRows.find(([key]) => key === row)?.[1];
  if (z === undefined) return null;
  const strip = row.length === 2 ? row : (row <= "e" ? "upper-" : "lower-") + column;
  return { strip, position: [(column - (breadboardColumns + 1) / 2) * breadboardPitch, breadboardTop, z] as [number, number, number] };
}

export function breadboardConductors(node: string, anchorIds: string[]) {
  const conductors = new Map<string, { node: string; anchor: string }[]>();
  for (const anchor of anchorIds) {
    const socket = breadboardSocket(anchor);
    if (!socket) throw new Error("Unknown breadboard socket " + anchor + ".");
    const endpoints = conductors.get(socket.strip) ?? [];
    endpoints.push({ node, anchor });
    conductors.set(socket.strip, endpoints);
  }
  return [...conductors.values()].filter(endpoints => endpoints.length > 1);
}
