const ignored = new Set(
  "a an the my and for with in on at item found lost black white pink gray grey green red blue purple yellow orange silver dark light small large new old".split(
    " ",
  ),
);
function words(title) {
  const out = new Set();
  for (const t of title.toLowerCase().match(/[a-z0-9]+|\p{Script=Han}+/gu) ||
    []) {
    if (t.length < 2 || ignored.has(t)) continue;
    if (/\p{Script=Han}/u.test(t)) {
      for (let i = 1; i < t.length; i++) {
        const w = t.slice(i - 1, i + 1);
        if (
          !/^(黑色|白色|红色|蓝色|丢失|捡到|一个|我的|遗失|绿色|粉色|黄色)$/.test(
            w,
          )
        )
          out.add(w);
      }
    } else out.add(t.length > 3 ? t.replace(/s$/, "") : t);
  }
  return out;
}
export function findMatches(report, items, places) {
  if (report.status !== "Missing") return [];
  const locs = new Map(places.map((p) => [p.id, p]));
  // The directory links legacy room IDs to their map buildings.
  const resolve = (id) => {
    const place = locs.get(id);
    return locs.get(place?.parent) ?? place;
  };
  const ids = [
    report.location_id,
    ...(report.alternatives ?? []).map((p) => p.location_id),
  ];
  const origins = ids.map(resolve);
  const start = report.event_time && report.date + "T" + report.event_time;
  const keys = words(report.title);
  const result = [];
  for (const item of items) {
    if (
      item.status !== "Open" ||
      item.mine ||
      item.category_id !== report.category_id ||
      item.date < report.date
    )
      continue;
    const place = resolve(item.location_id);
    if (
      place?.campus != null &&
      origins.every((o) => o?.campus != null && o.campus !== place.campus)
    )
      continue;
    const found = item.event_time && item.date + "T" + item.event_time;
    if (start && found && found < start) continue;
    // An object can be found long after its owner noticed the loss.
    const inside = Boolean(
      start && found && report.noticed_at && found <= report.noticed_at,
    );
    const same = ids.includes(item.location_id);
    const sameBuilding = place && origins.some((o) => o?.id === place.id);
    const name = [...words(item.title)].some((k) => keys.has(k));
    if (!(same || sameBuilding || name)) continue;
    const reasons = ["Same category"];
    if (same) reasons.push("Same location");
    else if (sameBuilding) reasons.push("Same building");
    if (inside) reasons.push("Within reported time range");
    if (name) reasons.push("Similar name");
    result.push({
      item,
      reasons,
      score:
        (same ? 3 : sameBuilding ? 2 : 0) + (name ? 2 : 0) + (inside ? 1 : 0),
    });
  }
  return result.sort(
    (a, b) => b.score - a.score || a.item.date.localeCompare(b.item.date),
  );
}
