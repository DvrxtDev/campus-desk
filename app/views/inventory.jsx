import { useLocale } from "../locale.jsx";
import { PlaceField } from "../places.jsx";
import React, { useState, useMemo } from "react";
import { useData, ref, day } from "../client.js";
import { Icon, Status, Photo, Empty, Load } from "../ui.jsx";

const PAGE_SIZE = 12;
const statuses = [
  ["Open", "Available"],
  ["Awaiting intake", "Awaiting intake"],
  ["Ready for pickup", "Ready for pickup"],
  ["Returned", "Returned"],
];
const orders = [
  ["recent", "Newest first"],
  ["oldest", "Oldest first"],
  ["name", "Item name"],
];

function Filter({ icon, label, value, options, onChange, placeholder }) {
  const { t } = useLocale();

  const caption = options.find(([id]) => id === value)?.[1] || placeholder;
  return (
    <label className="filter">
      {icon && <Icon name={icon} size={17} />}
      <span>{t(caption)}</span>
      <Icon name="down" size={16} />
      <select
        value={value}
        aria-label={t(label)}
        onChange={(e) => onChange(e.target.value)}
      >
        {placeholder && <option value="">{t(placeholder)}</option>}
        {options.map(([id, name]) => (
          <option key={id} value={id}>
            {t(name)}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Browse({ token, params, lookups, admin, navigate }) {
  const { t, zh, language } = useLocale();

  const query = params.get("q") || "";
  const [expanded, setExpanded] = useState(false);
  // Preserve unsent text across filter changes, but not a new search or Back.
  const source = useMemo(() => ({ query }), [query]);
  const [draft, setDraft] = useState(null);
  const search = draft?.source === source ? draft.text : query;
  const view = params.get("view") === "list" ? "list" : "grid";
  const order = params.get("order") || "recent";
  const category = params.get("category") || "";
  const location = params.get("location") || "";
  const status = params.get("status") || "";
  const filters = [
    [
      "category",
      "Category",
      "tag",
      "All categories",
      lookups.categories.map((c) => [String(c.id), c.name]),
    ],
    [
      "location",
      "Location",
      "pin",
      "All locations",
      lookups.locations.map((l) => [
        String(l.id),
        t(l.building) + " · " + t(l.room),
      ]),
    ],
    ["status", "Status", null, "All statuses", statuses],
  ];
  const applied = [
    ["q", query],
    ...filters.map(([key, , , , options]) => [
      key,
      options.find(([v]) => v === params.get(key))?.[1],
    ]),
  ].filter(([, v]) => v);
  const inventory = useData(
    "found-items?" + new URLSearchParams({ q: query, category, location }),
    token,
  );
  const visibleItems =
    inventory.data?.filter((item) => !status || item.status === status) ?? [];
  function change(key, value) {
    const next = new URLSearchParams(params);
    if (key === "clear") {
      for (const name of ["q", "category", "location", "status"])
        next.delete(name);
      setDraft(null);
    } else if (value) next.set(key, value);
    else next.delete(key);
    if (!["page", "view"].includes(key)) next.delete("page");
    navigate("browse" + (next.size ? "?" + next : ""));
    if (key === "page") document.getElementById("found-title")?.focus();
  }
  return (
    <>
      <h1 className="sr-only">{t("Campus Lost & Found System")}</h1>
      <section className="inventory" aria-labelledby="found-title">
        <div className="wrap">
          <div className="portal-heading">
            <h2 tabIndex={-1} id="found-title">
              <span lang="zh-CN">
                {applied.length
                  ? "查询结果"
                  : order === "recent"
                    ? "最新招领"
                    : "招领信息"}
              </span>
              <span>
                {applied.length
                  ? t("Search results")
                  : order === "recent"
                    ? t("Recently found")
                    : t("Found items")}
              </span>
            </h2>
          </div>
          <div className="catalog-head">
            <form
              className="search-box"
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                change("q", search.trim());
              }}
            >
              <input
                type="search"
                aria-label={t("Search inventory")}
                placeholder={t("Search by item, room or ID")}
                value={search}
                onChange={(e) => setDraft({ source, text: e.target.value })}
                maxLength={120}
              />
              <button aria-label={t("Search")}>
                <Icon name="search" size={20} />
                <span>{t("Search")}</span>
              </button>
            </form>
            <span className="item-total" role="status">
              {inventory.data &&
                visibleItems.length +
                  (zh
                    ? " 件物品"
                    : visibleItems.length === 1
                      ? " item"
                      : " items")}
            </span>
            <div className="toolbar">
              <button
                className="reveal"
                aria-expanded={expanded}
                aria-controls="scope"
                onClick={() => setExpanded(!expanded)}
              >
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 20 20"
                  stroke="currentColor"
                  fill="none"
                  strokeWidth="1.5"
                  aria-hidden="true"
                >
                  <path d="M2 6h4m4 0h8M2 14h8m4 0h4" />
                  <circle cx="8" cy="6" r="2" />
                  <circle cx="12" cy="14" r="2" />
                </svg>
                {t("Filters")}
              </button>
              <div className="view-options">
                <Filter
                  label={t("Sort items")}
                  value={order}
                  options={orders}
                  onChange={(v) => change("order", v)}
                />
                <div
                  className="view-toggle"
                  role="group"
                  aria-label={t("Inventory layout")}
                >
                  {["grid", "list"].map((mode) => (
                    <button
                      key={mode}
                      aria-pressed={view === mode}
                      aria-label={
                        mode === "grid" ? t("Grid view") : t("List view")
                      }
                      onClick={() => change("view", mode)}
                    >
                      <Icon name={mode} size={18} />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>{" "}
          <div className="filters" id="scope" hidden={!expanded}>
            {filters.map(([key, label, icon, placeholder, options]) =>
              key === "location" ? (
                <PlaceField
                  key={key}
                  filter
                  places={lookups.locations}
                  record={{ location_id: location }}
                  onChange={(v) => change("location", v)}
                />
              ) : (
                <Filter
                  key={key}
                  label={key === "q" ? label : t(label)}
                  icon={icon}
                  placeholder={t(placeholder)}
                  value={params.get(key) || ""}
                  options={options}
                  onChange={(v) => change(key, v)}
                />
              ),
            )}
          </div>
          {!!applied.length && (
            <div className="chips">
              {applied.map(([key, label]) => (
                <button
                  key={key}
                  aria-label={
                    t("Remove filter: ") + (key === "q" ? label : t(label))
                  }
                  onClick={() => change(key, "")}
                >
                  {key === "q" ? label : t(label)}
                  <Icon name="x" size={15} />
                </button>
              ))}
              <button className="text" onClick={() => change("clear")}>
                {t("Clear filters")}
              </button>
            </div>
          )}
          <Load
            state={inventory}
            label={t("Loading inventory")}
            variant="cards"
          >
            {() => {
              const ordered = visibleItems.slice();
              if (order === "oldest") ordered.reverse();
              if (order === "name")
                ordered.sort((a, b) => a.title.localeCompare(b.title));
              const pages = Math.ceil(ordered.length / PAGE_SIZE);
              const page = Math.max(
                1,
                Math.min(pages, parseInt(params.get("page"), 10) || 1),
              );
              if (!ordered.length)
                return (
                  <Empty
                    icon="search"
                    title={
                      applied.length
                        ? t("No matching items")
                        : t("No items yet")
                    }
                    action={
                      <div className="buttons">
                        {!applied.length && admin && (
                          <a
                            className="button primary"
                            href="#/report?kind=found"
                          >
                            {t("Report a found item")}
                          </a>
                        )}
                        {!admin && (
                          <a
                            href="#/report?kind=lost"
                            className="button primary"
                          >
                            {t("Report a lost item")}
                          </a>
                        )}
                      </div>
                    }
                  >
                    {applied.length
                      ? t("Try a shorter name or a different room.")
                      : t("Newly reported items will appear here.")}
                  </Empty>
                );
              return (
                <>
                  <div
                    className={
                      "item-grid " + (view === "list" ? "item-list" : "")
                    }
                  >
                    {ordered
                      .slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
                      .map((item, index) => (
                        <a
                          className="item-card"
                          key={item.id}
                          href={
                            "#/item/" +
                            item.id +
                            (params.size ? "?" + params : "")
                          }
                        >
                          <Photo item={item} eager={index < 4} />
                          <Status value={item.status} />
                          <div className="card-content">
                            <h3>{item.title}</h3>
                            <div className="photo-caption">
                              {t(item.building)} · {t(item.room)}
                              {item.location_note &&
                                " · " + item.location_note}{" "}
                              <span aria-hidden="true"> · </span>{" "}
                              <time dateTime={item.date}>
                                {view === "list"
                                  ? day(item.date, language)
                                  : new Intl.DateTimeFormat(language, {
                                      month: "short",
                                      day: "numeric",
                                      timeZone: "Asia/Shanghai",
                                      ...(item.date.slice(0, 4) !==
                                      new Date(Date.now() + 28800000)
                                        .toISOString()
                                        .slice(0, 4)
                                        ? { year: "numeric" }
                                        : {}),
                                    }).format(new Date(item.date))}
                              </time>
                              <span className="category">
                                {t(item.category)}
                              </span>
                            </div>
                          </div>
                          <span className="item-ref">{ref(item.id)}</span>
                        </a>
                      ))}
                  </div>
                  {pages > 1 && (
                    <nav className="pagination" aria-label={t("Results pages")}>
                      <button
                        disabled={page === 1}
                        onClick={() => change("page", page - 1)}
                      >
                        {t("Previous")}
                      </button>
                      <span>
                        {zh
                          ? "第 " + page + " 页，共 " + pages + " 页"
                          : t("Page ") + page + " of " + pages}
                      </span>
                      <button
                        disabled={page === pages}
                        onClick={() => change("page", page + 1)}
                      >
                        {t("Next")}
                      </button>
                    </nav>
                  )}
                </>
              );
            }}
          </Load>
        </div>
      </section>
    </>
  );
}
