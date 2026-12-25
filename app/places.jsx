import Image from "next/image";
import { useLocale } from "./locale.jsx";
import { chinese } from "./translate.js";
import React, { useEffect, useEffectEvent, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./ui.jsx";

export const campuses = [
  {
    title: "Main campus",
    cn: "校本部",
    mid: [23000, 35300],
    bounds: [0, 28672, 36864, 43008],
  },
  {
    title: "Jinniuhu",
    cn: "金牛湖",
    mid: [32000, 12100],
    bounds: [22528, 6144, 40960, 18432],
  },
];
const limit = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const value = (p, tr = (v) => v) =>
  p ? tr(p.building) + " · " + tr(p.room) : "";
const fold = (s) => s.toLowerCase().normalize("NFKC").replace(/[\s·\-–_]/g, "");
const has = (p, q) =>
  fold(
    [
      value(p),
      value(p, chinese),
      chinese(p.group),
      p.source,
      p.alias,
      p.group,
      campuses[p.campus]?.cn,
    ].join(" "),
  ).includes(fold(q));
const mapped = (places, id) => {
  const place = places.find((p) => p.id === +id);
  return place?.parent ? places.find((p) => p.id === place.parent) : place;
};
export const byQuery = (places, q) =>
  places
    .filter((p) => has(p, q))
    .sort(
      (a, b) =>
        Number(fold(b.building).startsWith(fold(q))) -
          Number(fold(a.building).startsWith(fold(q))) ||
        Number(fold(b.alias || "").startsWith(fold(q))) -
          Number(fold(a.alias || "").startsWith(fold(q))),
    );
function Dropdown({ label, places, selected, choose, filter }) {
  const { t } = useLocale();

  const [open, setOpen] = useState(false),
    [q, setQ] = useState(""),
    [ix, setIx] = useState(0);
  const uid = useId(),
    field = useRef(),
    list = useRef();
  const rows = useMemo(() => (q ? byQuery(places, q) : places), [q, places]);
  useEffect(() => {
    if (open) list.current?.children[ix]?.scrollIntoView({ block: "nearest" });
  }, [ix, open, q]);
  function close() {
    setQ("");
    setOpen(false);
    setIx(0);
  }
  function pick(place) {
    choose(place);
    close();
    field.current.blur();
  }
  const placeholder = filter ? "All locations" : "Search a building or place";
  return (
    <div
      className="place-drop"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) close();
      }}
    >
      <div className="place-entry">
        <Icon name="pin" size={18} />
        <input
          ref={field}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-label={label || t("Location")}
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={uid}
          aria-activedescendant={open && rows[ix] ? uid + ix : undefined}
          required={!filter}
          placeholder={open ? t("Name, pinyin or category") : t(placeholder)}
          onInvalid={() => {
            setOpen(true);
            setQ("");
          }}
          onFocus={() => {
            setOpen(true);
            setIx(Math.max(0, places.indexOf(selected)));
          }}
          onClick={() => setOpen(true)}
          value={open ? q : value(selected, t)}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
            setIx(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              close();
              field.current.blur();
            }
            if (e.key === "Enter") {
              e.preventDefault();
              if (open && rows[ix]) pick(rows[ix]);
              else setOpen(true);
            }
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setOpen(true);
              setIx(
                limit(
                  ix + (e.key === "ArrowDown" ? 1 : -1),
                  0,
                  Math.max(0, rows.length - 1),
                ),
              );
            }
          }}
        />
        {selected ? (
          <button
            type="button"
            aria-label={t("Clear location")}
            onClick={() => pick(null)}
          >
            <Icon name="x" size={17} />
          </button>
        ) : (
          <button
            type="button"
            aria-label={t("Show location list")}
            onClick={() => field.current.focus()}
          >
            <Icon name="down" size={17} />
          </button>
        )}
      </div>
      {open && (
        <div
          ref={list}
          id={uid}
          className="place-options"
          role="listbox"
          aria-label={t("Campus places")}
        >
          {rows.map((p, n) => (
            <div
              key={p.id}
              role="option"
              id={uid + n}
              aria-selected={selected?.id === p.id}
              className={ix === n ? "pointed" : ""}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(p)}
            >
              <b>{t(p.building)}</b>
              <small>
                {t(p.room)} · {t(p.group)}
              </small>
            </div>
          ))}
          {!rows.length && <p>{t("No places found. Try the campus map.")}</p>}
        </div>
      )}
    </div>
  );
}

export function PlaceField({
  prefix = "",
  label,
  places,
  record = {},
  filter = false,
  onChange,
}) {
  const { t } = useLocale();

  const [chosen, setChosen] = useState(record.location_id);
  const [pin, setPin] = useState(
    record.pin_x != null ? { x: record.pin_x, y: record.pin_y } : null,
  );
  const [open, setOpen] = useState(false);
  const selected = places.find(
    (p) => p.id === Number(filter ? record.location_id : chosen),
  );
  function choose(p, point = null) {
    setPin(point);
    setChosen(p?.id);
    onChange?.(p ? String(p.id) : "");
    setOpen(false);
  }
  return (
    <div className={"place-field" + (filter ? " compact" : "")}>
      {!filter && <strong>{label || t("Location")}</strong>}
      <div className="choose-place">
        <Dropdown {...{ label, places, selected, choose, filter }} />
        <button
          type="button"
          className="open-map"
          onClick={() => setOpen(true)}
        >
          <MapIcon />
          {filter ? t("Map") : pin ? t("Edit pin") : t("Choose on map")}
        </button>
      </div>
      {!filter && (
        <>
          <input
            type="hidden"
            name={prefix + "location_id"}
            value={selected?.id || ""}
          />
          {pin && (
            <>
              <input type="hidden" name={prefix + "pin_x"} value={pin.x} />
              <input type="hidden" name={prefix + "pin_y"} value={pin.y} />
            </>
          )}
          <p className="location-hint">
            {selected
              ? value(selected, t) + (pin ? t(" · Custom pin") : "")
              : t(
                  "Search in Chinese or pinyin, or select a spot on NUIST’s map.",
                )}
          </p>
        </>
      )}
      {open && (
        <MapPanel
          places={places}
          initial={mapped(places, selected?.id)}
          initialPin={pin}
          filter={filter}
          onDone={choose}
          close={() => setOpen(false)}
        />
      )}
    </div>
  );
}

export function ViewPlace({ places, record }) {
  const { t } = useLocale();

  const [open, setOpen] = useState(false);
  const initial = mapped(places, record.location_id);
  if (initial?.x == null) return null;
  return (
    <>
      <button
        type="button"
        className="text view-place"
        onClick={() => setOpen(true)}
      >
        {t("View on map")}
      </button>
      {open && (
        <MapPanel
          places={places}
          initial={initial}
          initialPin={
            record.pin_x != null ? { x: record.pin_x, y: record.pin_y } : null
          }
          close={() => setOpen(false)}
        />
      )}
    </>
  );
}

function MapIcon() {
  return (
    <svg
      aria-hidden="true"
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    >
      <path d="M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3ZM9 2v17m6-14v17" />
    </svg>
  );
}

export function MapPanel({
  places,
  initial,
  initialPin,
  close,
  onDone,
  filter,
}) {
  const { t, zh } = useLocale();

  const dialog = useRef(),
    list = useRef();
  const [campus, setCampus] = useState(initial?.campus ?? 0),
    [selection, select] = useState(initial?.x ? initial : null);
  const [pin, setPin] = useState(initialPin),
    [q, search] = useState(""),
    [group, setGroup] = useState("");
  const readOnly = !onDone,
    home = campuses[campus];
  const [camera, move] = useState({
    x: initialPin?.x ?? initial?.x ?? home.mid[0],
    y: initialPin?.y ?? initial?.y ?? home.mid[1],
    scale: initial?.x ? 1.6 : 0,
  });
  const options = useMemo(
    () => places.filter((p) => p.campus === campus),
    [places, campus],
  );
  const groups = useMemo(
    () => [...new Set(options.map((p) => p.group))].sort(),
    [options],
  );
  const results = useMemo(
    () =>
      byQuery(
        options.filter((p) => !group || p.group === group),
        q,
      ),
    [options, q, group],
  );
  const ordered = useMemo(
    () =>
      pin ? [...results].sort((a, b) => dist(a, pin) - dist(b, pin)) : results,
    [results, pin],
  );
  useEffect(() => {
    const el = dialog.current;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    el.showModal();
    return () => {
      el.close();
      document.body.style.overflow = old;
    };
  }, []);
  useEffect(() => {
    if (list.current) list.current.scrollTop = 0;
  }, [q, group, pin, campus]);
  useEffect(() => {
    if (!selection || pin || !list.current) return;
    const row = list.current.querySelector(".chosen");
    if (row) row.scrollIntoView({ block: "nearest" });
  }, [selection, pin]);
  function focus(p) {
    select(p);
    setPin(null);
    move({ x: p.x, y: p.y, scale: 1.65 });
  }
  function changeCampus(n) {
    setCampus(n);
    select(null);
    setPin(null);
    search("");
    setGroup("");
    const [x, y] = campuses[n].mid;
    move({ x, y, scale: 0 });
  }
  function pointAt(point) {
    if (readOnly) return;
    const near = [...options].sort(
      (a, b) => dist(a, point) - dist(b, point),
    )[0];
    search("");
    setGroup("");
    setPin(point);
    select(near && dist(near, point) <= 1100 ? near : null);
  }
  const title = useId();
  return createPortal(
    <dialog
      ref={dialog}
      aria-labelledby={title}
      className="map-panel"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="map-window">
        <div className="map-top">
          <h2 id={title}>
            {readOnly ? t("Item location") : t("Choose a location")}
          </h2>
          {!readOnly && (
            <div className="campus-switch">
              {campuses.map((v, n) => (
                <button
                  type="button"
                  key={n}
                  aria-pressed={campus === n}
                  onClick={() => changeCampus(n)}
                >
                  {v.title} <span>{v.cn}</span>
                </button>
              ))}
            </div>
          )}
          <button
            className="close-map"
            aria-label={t("Close map")}
            onClick={close}
          >
            <Icon name="x" />
          </button>
        </div>
        <div className={"map-main" + (readOnly ? " map-only" : "")}>
          <MapSurface
            {...{
              home,
              camera,
              move,
              results,
              selection,
              pin,
              readOnly,
              pointAt,
              focus,
            }}
          />
          {!readOnly && (
            <aside className="map-sidebar">
              <div className="map-search">
                <input
                  type="search"
                  aria-label={t("Search map places")}
                  placeholder={t("Name or pinyin")}
                  value={q}
                  onChange={(e) => {
                    search(e.target.value);
                    setPin(null);
                    select(null);
                  }}
                />
                <select
                  aria-label={t("Type of place")}
                  value={group}
                  onChange={(e) => {
                    setGroup(e.target.value);
                    setPin(null);
                    select(null);
                  }}
                >
                  <option value="">{t("All types")}</option>
                  {groups.map((g) => (
                    <option key={g} value={g}>
                      {t(g)}
                    </option>
                  ))}
                </select>
              </div>
              <p className="map-summary">
                {pin
                  ? t("Nearest places")
                  : ordered.length + (zh ? " 个地点" : " places")}{" "}
                · {t(home.title)}
              </p>
              <div ref={list} className="map-results">
                {ordered.map((p) => (
                  <button
                    key={p.id}
                    className={p.id === selection?.id ? "chosen" : ""}
                    onClick={() =>
                      pin && !filter && dist(p, pin) <= 1100
                        ? select(p)
                        : focus(p)
                    }
                  >
                    <span>{t(p.building)}</span>
                    <small>{t(p.group)}</small>
                  </button>
                ))}
                {!ordered.length && (
                  <p>{t("No match here. Try another campus or category.")}</p>
                )}
              </div>
            </aside>
          )}
        </div>
        <div className="map-actions">
          <div aria-live="polite">
            <strong>
              {selection
                ? value(selection, t)
                : pin
                  ? t("No mapped place close to this point")
                  : t("Tap a building or pick from the list")}
            </strong>
            <small>
              {selection
                ? pin && !filter
                  ? t("Pin near this place · ") + t(selection.group)
                  : t(selection.group)
                : pin
                  ? t("Try a closer spot or choose a nearby place.")
                  : t("Drag to pan. Pinch or use + and − to zoom.")}
            </small>
          </div>
          {readOnly ? (
            <button className="primary" onClick={close}>
              {t("Done")}
            </button>
          ) : (
            <button
              className="primary"
              disabled={!selection}
              onClick={() => onDone(selection, filter ? null : pin)}
            >
              {filter ? t("Filter here") : t("Use location")}
            </button>
          )}
        </div>
      </div>
    </dialog>,
    document.body,
  );
}

// NUIST mobile layer 2 has 256px tiles at 8 source units per pixel.
// Use the map's projected x/y directly so a saved pin never depends on viewport size.
export function MapSurface({
  home,
  camera,
  move,
  results,
  selection,
  pin,
  readOnly,
  pointAt,
  focus,
  layer,
}) {
  const { t } = useLocale();

  const area = useRef(),
    gesture = useRef({ pointers: new Map() });
  const [{ w, h }, resize] = useState({ w: 0, h: 0 });
  const [left, top, right, bottom] = home.bounds;
  const base = Math.max(
    (w * 8) / (right - left),
    (h * 8) / (bottom - top),
    0.18,
  );
  const scale = limit(camera.scale || Math.max(0.6, w / 1500, base), base, 4);
  const u = scale / 8;
  const clampCamera = (x, y, s) => ({
    x: limit(x, left + (w * 4) / s, right - (w * 4) / s),
    y: limit(y, top + (h * 4) / s, bottom - (h * 4) / s),
    scale: s,
  });
  const view = clampCamera(camera.x, camera.y, scale);
  const x0 = view.x - w / 2 / u,
    y0 = view.y - h / 2 / u;
  function zoom(factor, dx = 0, dy = 0) {
    const s = limit(scale * factor, base, 4);
    move(
      clampCamera(
        view.x + dx * (1 / u - 8 / s),
        view.y + dy * (1 / u - 8 / s),
        s,
      ),
    );
  }
  const zoomFromWheel = useEffectEvent(zoom);
  useEffect(() => {
    const el = area.current;
    const size = new ResizeObserver(() =>
      resize({ w: el.clientWidth, h: el.clientHeight }),
    );
    size.observe(el);
    function wheel(e) {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      zoomFromWheel(
        Math.exp(-limit(e.deltaY, -200, 200) * 0.0028),
        e.clientX - rect.left - rect.width / 2,
        e.clientY - rect.top - rect.height / 2,
      );
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      size.disconnect();
      el.removeEventListener("wheel", wheel);
    };
  }, []);
  function begin(e) {
    if (e.button !== 0) return;
    const g = gesture.current;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = { x: e.clientX, y: e.clientY };
    g.pointers.set(e.pointerId, p);
    if (g.pointers.size === 1) {
      g.start = p;
      g.view = view;
      g.drag = false;
      g.target = e.target.closest("[data-place]")?.dataset.place;
    } else {
      g.drag = true;
      const [a, b] = g.pointers.values();
      g.gap = dist(a, b);
    }
  }
  function pan(e) {
    const g = gesture.current;
    if (!g.pointers.has(e.pointerId)) return;
    const p = { x: e.clientX, y: e.clientY };
    g.pointers.set(e.pointerId, p);
    if (g.pointers.size > 1) {
      const [a, b] = g.pointers.values(),
        gap = dist(a, b);
      const r = area.current.getBoundingClientRect();
      if (g.gap > 0 && gap > 0)
        zoom(
          gap / g.gap,
          (a.x + b.x - w) / 2 - r.left,
          (a.y + b.y - h) / 2 - r.top,
        );
      g.gap = gap;
      return;
    }
    if (dist(p, g.start) > 5) g.drag = true;
    if (g.drag)
      move(
        clampCamera(
          g.view.x - (p.x - g.start.x) / u,
          g.view.y - (p.y - g.start.y) / u,
          scale,
        ),
      );
  }
  function end(e) {
    const g = gesture.current;
    if (!g.pointers.delete(e.pointerId)) return;
    if (g.pointers.size) {
      g.start = g.pointers.values().next().value;
      g.view = view;
      return;
    }
    if (g.drag || readOnly || e.type === "pointercancel") return;
    const p = results.find((x) => x.id === +g.target);
    if (p) {
      focus(p);
      return;
    }
    const rect = area.current.getBoundingClientRect();
    pointAt({
      x: Math.round(x0 + (e.clientX - rect.left) / u),
      y: Math.round(y0 + (e.clientY - rect.top) / u),
    });
  }
  function keyboard(e) {
    const shifts = {
      ArrowRight: [1, 0],
      ArrowLeft: [-1, 0],
      ArrowDown: [0, 1],
      ArrowUp: [0, -1],
    };
    if (shifts[e.key]) {
      e.preventDefault();
      let [a, b] = shifts[e.key];
      move(clampCamera(view.x + (80 * a) / u, view.y + (80 * b) / u, scale));
    }
    if (e.key === "+" || e.key === "=") zoom(1.4);
    if (e.key === "-") zoom(1 / 1.4);
    if (e.key === "Enter" && !readOnly) {
      e.preventDefault();
      pointAt({ x: Math.round(view.x), y: Math.round(view.y) });
    }
  }
  const tiles = [];
  if (w && h)
    for (
      let i = Math.max(left / 2048, Math.floor(x0 / 2048));
      i < Math.min(right / 2048, Math.ceil((x0 + w / u) / 2048));
      i++
    )
      for (
        let j = Math.max(top / 2048, Math.floor(y0 / 2048));
        j < Math.min(bottom / 2048, Math.ceil((y0 + h / u) / 2048));
        j++
      ) {
        const l = Math.round((i * 2048 - x0) * u),
          t = Math.round((j * 2048 - y0) * u);
        tiles.push(
          <Image
            unoptimized
            loading="eager"
            width={256}
            height={256}
            alt=""
            draggable={false}
            key={i + "_" + j}
            src={"/nuist/map/" + i + "_" + j + ".jpg"}
            style={{
              left: l,
              top: t,
              width: Math.round(((i + 1) * 2048 - x0) * u) - l,
              height: Math.round(((j + 1) * 2048 - y0) * u) - t,
            }}
          />,
        );
      }
  const loc = (p) => ({ left: (p.x - x0) * u, top: (p.y - y0) * u });
  // Keep labels, dots, controls and the selected pin from covering each other.
  const dots = [],
    occupied = [
      { left: w - 67, top: 0, right: w, bottom: 155 },
      { left: w - 174, top: h - 34, right: w, bottom: h },
    ];
  if (pin || selection) {
    const pos = loc(pin || selection);
    const half = Math.min(
      112,
      Math.max(40, (selection?.building?.length || 3) * 8 + 15),
    );
    occupied.push({
      left: pos.left - half,
      top: pos.top - 78,
      right: pos.left + half,
      bottom: pos.top + 10,
    });
  }
  function clear(rect) {
    return (
      rect.left > 0 &&
      rect.top > 0 &&
      rect.right < w &&
      rect.bottom < h &&
      !occupied.some(
        (r) =>
          rect.left < r.right &&
          rect.right > r.left &&
          rect.top < r.bottom &&
          rect.bottom > r.top,
      )
    );
  }

  const priority = [
    10022, 10023, 10280, 10241, 10006, 10029, 10209, 10002, 10000, 10036,
  ];
  const ranking = (p) =>
    priority.includes(p.id)
      ? -1
      : [
            "Academic buildings",
            "Venues",
            "Sports",
            "Gates",
            "Administration",
          ].includes(p.group)
        ? 0
        : 1;
  if (!readOnly && !layer)
    for (const p of [...results].sort((a, b) => ranking(a) - ranking(b))) {
      const pos = loc(p);
      if (
        pos.left < 0 ||
        pos.top < 0 ||
        pos.left > w ||
        pos.top > h ||
        selection?.id === p.id
      )
        continue;
      const label = p.building.split(/[（(]/)[0];
      const half = label.length * 7 + 12;
      const rect = {
        left: pos.left - half,
        right: pos.left + half,
        top: pos.top - 40,
        bottom: pos.top + 9,
      };
      const dot = {
        left: pos.left - 10,
        right: pos.left + 10,
        top: pos.top - 10,
        bottom: pos.top + 10,
      };
      const show = label.length < 12 && clear(rect);
      if (!show && (scale < 1.05 || !clear(dot))) continue;
      occupied.push(show ? rect : dot);
      dots.push({ p, pos, label: show ? label : null });
    }
  return (
    <div className="map-holder">
      <div
        ref={area}
        className={"map-viewport" + (layer === "heat" ? " heat-layer" : "")}
        role="region"
        tabIndex={0}
        aria-label={t(
          "NUIST campus map. Use arrow keys to move, plus and minus to zoom and Enter to choose the center.",
        )}
        onKeyDown={keyboard}
        onPointerDown={begin}
        onPointerMove={pan}
        onPointerUp={end}
        onPointerCancel={end}
      >
        {tiles}
        {layer && results.filter(p => p.amount || p.level).map(p => (
          <span key={p.id} data-place={p.id} aria-hidden="true"
            title={p.building + " · " + (p.band || p.amount)}
            className={"spatial-marker " + (layer === "heat" ? "heat-" + (p.level || 1) : "inventory-marker") + (selection?.id === p.id ? " selected" : "")}
            style={loc(p)}>{p.band || p.amount}</span>
        ))}
        {dots.map(({ p, pos, label }) => {
          return (
            <span
              aria-hidden="true"
              key={p.id}
              title={t(p.building)}
              className="map-dot"
              style={pos}
              data-place={p.id}
            >
              {label && <span>{label}</span>}
            </span>
          );
        })}
        {(selection || pin) && (!layer || !(selection?.amount || selection?.level)) && (
          <div className="map-pin" style={loc(pin || selection)}>
            <span>{selection?.building || t("Pin")}</span>
            <svg width="30" height="39" viewBox="0 0 30 39">
              <path
                d="M15 38S1 22 1 15a14 14 0 0 1 28 0c0 7-14 23-14 23Z"
                fill="#bd3b24"
                stroke="white"
                strokeWidth="2"
              />
              <circle cx="15" cy="15" r="5" fill="white" />
            </svg>
          </div>
        )}
      </div>
      <div className="map-controls">
        <button aria-label={t("Zoom in")} onClick={() => zoom(1.5)}>
          +
        </button>
        <button aria-label={t("Zoom out")} onClick={() => zoom(1 / 1.5)}>
          −
        </button>
        <button
          aria-label={t("Recenter map")}
          title={t("Recenter")}
          onClick={() =>
            move({
              x: pin?.x ?? selection?.x ?? home.mid[0],
              y: pin?.y ?? selection?.y ?? home.mid[1],
              scale: selection ? 1.65 : 0,
            })
          }
        >
          <Icon name="pin" />
        </button>
      </div>
      <a
        className="map-credit"
        target="_blank"
        rel="noreferrer"
        href="https://map.nuist.edu.cn/"
      >
        NUIST 校园地图 · You800
      </a>
    </div>
  );
}
