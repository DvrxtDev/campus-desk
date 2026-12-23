export function placeCounts(items, places, mode) {
  const ids = new Map(places.map(p => [p.id, p.parent || p.id]));
  const counts = new Map();
  for (const i of items) {
    if (mode === "inventory" && i.status !== "Open") continue;
    if (i.status === "Archived") continue;
    const id = ids.get(i.location_id);
    if (id) counts.set(id, (counts.get(id) || 0) + 1);
  }
  return counts;
}
export function recentPlaces(previous, id) {
  return [id, ...previous.filter(p => p !== id)].slice(0, 5);
}
