import React, { useEffect, useMemo, useState } from "react";
import { useData } from "../client.js";
import { useLocale } from "../locale.jsx";
import { byQuery, campuses, MapSurface } from "../places.jsx";
import { Icon, Load, PageTitle } from "../ui.jsx";
import { placeCounts, recentPlaces } from "../spatial.js";

export function SpatialMap({ token, user, places, admin }) {
  const { t } = useLocale();
  const [mode, setMode] = useState("inventory");
  const inventory = useData("found-items", token);
  return <div className="spatial-page">
    <PageTitle tag={t("Campus directory")} title={t("Explore campus")}>
      {t("Find available items by building, or explore patterns in campus reports.")}
    </PageTitle>
    <div className="spatial-tabs" aria-label={t("Map layer")}>
      {[
        ["inventory", "Available items"], ["found", "Found activity"],
        ...(admin ? [["lost", "Lost report hotspots"]] : []),
      ].map(([key, label]) => <button key={key} aria-pressed={mode === key}
        onClick={() => setMode(key)}>{t(label)}</button>)}
    </div>
    {mode === "lost" && admin
      ? <LostLayer {...{ token, user, places }} />
      : <Load state={inventory} label={t("Loading campus inventory")}>
          {items => <MapExplorer key={mode} {...{ mode, user, places, items }} />}
        </Load>}
  </div>;
}
function LostLayer({ token, user, places }) {
  const state = useData("spatial-hotspots", token);
  return <Load state={state} label={useLocale().t("Loading aggregated reports")}>
    {hotspots => <MapExplorer key="lost" mode="lost" {...{ user, places, hotspots }} />}
  </Load>;
}
function MapExplorer({ mode, user, places, items = [], hotspots = [] }) {
  const { t, zh } = useLocale();
  const [campus, setCampus] = useState(0);
  const [camera, move] = useState({ x: campuses[0].mid[0], y: campuses[0].mid[1], scale:.35 });
  const [query, setQuery] = useState("");
  const [selected, select] = useState(null);
  const [recent, setRecent] = useState([]);
  const cacheKey = "nuist-map-recent-" + (user?.id || "guest");
  useEffect(() => {
    try {
      const ids = JSON.parse(sessionStorage.getItem(cacheKey) || "[]");
      setRecent(Array.isArray(ids) ? ids.filter(Number.isInteger).slice(0, 5) : []);
    } catch { setRecent([]); }
  }, [cacheKey]);
  function remember(id) {
    setRecent(previous => {
      const next = recentPlaces(previous, id);
      try { sessionStorage.setItem(cacheKey, JSON.stringify(next)); } catch {}
      return next;
    });
  }
  const points = useMemo(() => {
    const counts = placeCounts(items, places, mode);
    const bands = new Map(hotspots.map(h => [h.location_id, h]));
    return places.filter(p => !p.parent && Number.isFinite(p.x) && Number.isFinite(p.y))
      .map(p => ({ ...p, ...(mode === "lost" ? bands.get(p.id) : {
        amount: counts.get(p.id) || 0, level: counts.get(p.id) >= 11 ? 3 : counts.get(p.id) >= 6 ? 2 : counts.get(p.id) ? 1 : 0,
      }) }));
  }, [places, items, mode, hotspots]);
  // Only count-bearing found points or privacy-approved lost bands are rendered.
  const active = p => mode === "lost" ? !!p.band : p.amount > 0;
  const campusPoints = points.filter(p => p.campus === campus);
  const activity = campusPoints.filter(active);
  const rows = query.trim()
    ? byQuery(points, query.trim()).slice(0, 40)
    : [...activity].sort((a,b) => mode === "lost" ? b.level-a.level : b.amount-a.amount);
  const selection = points.find(p => p.id === selected);
  function chooseCampus(index) {
    setCampus(index); select(null); setQuery("");
    move({ x: campuses[index].mid[0], y: campuses[index].mid[1], scale:.35 });
  }
  function focus(p) {
    setCampus(p.campus); select(p.id); move({x:p.x, y:p.y, scale:1.1});
    // Do not store staff-only hotspot interaction history.
    if (mode !== "lost") remember(p.id);
  }
  function pointAt(pin) {
    const nearest = [...campusPoints].sort((a,b) =>
      Math.hypot(a.x-pin.x,a.y-pin.y)-Math.hypot(b.x-pin.x,b.y-pin.y))[0];
    if (nearest && Math.hypot(nearest.x-pin.x,nearest.y-pin.y) < 650) focus(nearest);
  }
  const countLabel = p => mode === "lost" ? p.band || "—" : p.amount;
  const summary = mode === "lost" ? activity.length : activity.reduce((a,p)=>a+p.amount,0);
  const recentRows = recent.map(id => points.find(p=> p.id === id)).filter(Boolean);
  return <>
    <div className="spatial-summary">
      <div><strong>{summary}</strong><span>{t(mode === "lost" ? "Visible hotspot locations" : mode === "found" ? "Found item records" : "Available to claim")}</span></div>
      <div><strong>{campusPoints.length}</strong><span>{t("Mapped locations")}</span></div>
      <p>{t(mode === "lost"
        ? "Last 90 days · primary location only · at least three distinct reporters per location. Counts are grouped; smaller groups are hidden."
        : mode === "found" ? "All non-archived found records, including returned items. Based on the recorded finding location."
        : "Open found reports by finding location, not the physical collection desk.")}</p>
    </div>
    <div className="spatial-frame">
      <aside className="spatial-side">
        <label className="spatial-search"><span>{t("Search a building or place")}</span>
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder={zh ? "临江楼 / 图书馆" : "Linjiang / Library"} />
        </label>
        {mode !== "lost" && !query && recentRows.length > 0 && <div className="spatial-recent">
          <div><strong>{t("Recently searched locations")}</strong><button onClick={() => { setRecent([]); try { sessionStorage.removeItem(cacheKey); } catch {} }}>{t("Clear")}</button></div>
          {recentRows.map(p=><button key={p.id} onClick={()=>focus(p)}>{p.building}</button>)}
        </div>}
        <div className="spatial-list-title">{t(query ? "Search results" : "Locations with activity")} <span>{rows.length}</span></div>
        <div className="spatial-list">
          {!rows.length && <p>{t(query ? "No matching locations." : "No activity to display. Search for any campus building.")}</p>}
          {rows.map(p=><button key={p.id} onClick={()=>focus(p)} aria-pressed={selected===p.id}>
            <span><strong>{p.building}</strong><small>{t(p.room)} · {t(p.group)}</small></span>
            <b>{countLabel(p)}</b>
          </button>)}
        </div>
      </aside>
      <div className="spatial-main">
        <div className="spatial-map-bar">
          <div className="spatial-campus" aria-label={t("Campus")}>{campuses.map((c,i)=><button key={c.title} aria-pressed={campus===i} onClick={()=>chooseCampus(i)}>{t(c.title)}</button>)}</div>
          <div className="spatial-legend">{mode === "inventory" ? <><i className="blue-dot" />{t("Available items")}</> : <>{t("Activity level")} <i className="heat-key low" />{mode === "lost" ? "3–5" : "1–5"} <i className="heat-key mid" />6–10 <i className="heat-key high" />11+</>}</div>
        </div>
        <MapSurface home={campuses[campus]} camera={camera} move={move} results={campusPoints.map(p=>mode==="lost"?p:{...p,level:p.amount?p.level:0})}
          selection={selection?.campus===campus?selection:null} pin={null} focus={focus} pointAt={pointAt} layer={mode==="inventory"?"inventory":"heat"} />
        {selection && <div className="spatial-selection">
          <div><small>{t("Selected location")}</small><h3>{selection.building}</h3><p>{selection.alias}</p></div>
          {mode === "lost" ? <div><strong>{selection.band || "—"}</strong><small>{t(selection.band ? "Distinct reporters (range)" : "No publishable hotspot")}</small></div> :
            <a className="button primary" href={"#/browse?location="+selection.id+(mode==="inventory"?"&status=Open":"")}>{t("Browse items")} <Icon name="arrow" /></a>}
        </div>}
      </div>
    </div>
    <p className="spatial-footnote">{t("Campus map and location directory: NUIST. Activity is based on project data, not an official university statistic.")}</p>
  </>;
}
