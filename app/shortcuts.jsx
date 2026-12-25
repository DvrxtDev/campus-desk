import { ReportSummary } from "./reporting.jsx";
import { useLocale } from "./locale.jsx";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useData, day, ref } from "./client.js";
import { Empty, Icon, Load, PageTitle, Photo } from "./ui.jsx";
import { findMatches } from "./matches.js";

function Categories({ token, categories, close, apply }) {
  const { t, zh } = useLocale();

  const dialog = useRef();
  const inventory = useData("found-items", token);
  useEffect(() => {
    const el = dialog.current,
      old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    el.showModal();
    return () => {
      el.close();
      document.body.style.overflow = old;
    };
  }, []);
  return createPortal(
    <dialog
      ref={dialog}
      className="category-modal"
      aria-labelledby="category-modal-title"
      onCancel={close}
    >
      <div className="map-top">
        <h2 id="category-modal-title">{t("Browse by category")}</h2>
        <button
          aria-label={t("Close categories")}
          className="close-map"
          onClick={close}
        >
          <Icon name="x" />
        </button>
      </div>
      <Load state={inventory} label={t("Loading counts")}>
        {(data) => {
          const available = data.filter((i) => i.status === "Open");
          return (
            <div className="category-list">
              <p>{t("Show items that are still available to claim.")}</p>
              {[{ id: "", name: "All categories" }, ...categories].map((c) => {
                const count = c.id
                  ? available.filter((i) => i.category_id === c.id).length
                  : available.length;
                return (
                  <button
                    type="button"
                    key={c.id}
                    onClick={() => apply({ category: c.id, status: "Open" })}
                  >
                    <span>{t(c.name)}</span>
                    <span>
                      {count} {zh ? "件" : count === 1 ? "item" : "items"}
                    </span>
                  </button>
                );
              })}
            </div>
          );
        }}
      </Load>
    </dialog>,
    document.body,
  );
}

export function Shortcuts({ hash, admin, menu, token, lookups, closeMenu }) {
  const { t } = useLocale();

  const [modal, setModal] = useState(null);
  const route = useMemo(() => ({ hash, token }), [hash, token]);
  function apply(filters) {
    const q = new URLSearchParams(
      Object.entries(filters).filter(([, val]) => val),
    );
    setModal(null);
    window.location.hash = "/browse?" + q;
    requestAnimationFrame(() =>
      document
        .getElementById("found-title")
        ?.scrollIntoView({ block: "start" }),
    );
  }
  const destinations = admin
    ? [
        ["staff?view=history", "审核记录", "Decisions"],
        ["pickup?view=history", "领取记录", "Pickup history"],
      ]
    : [
        ["matches", "失物匹配", "Possible matches"],
        ["activity?tab=claims", "认领进度", "My claims"],
      ];
  return (
    <>
      <nav
        aria-label={t("Lost and found shortcuts")}
        className={"shortcuts" + (menu ? " show" : "")}
      >
        {[
          ["categories", "物品分类", "Categories"],
        ].map(([key, cn, en]) => (
          <button
            type="button"
            key={key}
            aria-haspopup="dialog"
            disabled={!lookups.data}
            title={lookups.error || en}
            onClick={() => {
              closeMenu();
              setModal({ key, route });
            }}
          >
            <span lang="zh-CN">{cn}</span>
            <span>{en}</span>
          </button>
        ))}
        <a href="#/campus-map" aria-current={hash === "campus-map" ? "page" : undefined} onClick={closeMenu}>
          <span lang="zh-CN">地图查找</span><span>Map search</span>
        </a>
        {destinations.map(([route, cn, en]) => (
          <a
            href={"#/" + route}
            key={route}
            aria-current={
              hash === route ||
              (route === "matches" && hash.startsWith("matches?"))
                ? "page"
                : undefined
            }
            onClick={closeMenu}
          >
            <span lang="zh-CN">{cn}</span>
            <span>{en}</span>
          </a>
        ))}
      </nav>
      {modal?.route === route && modal.key === "categories" && lookups.data && (
        <Categories
          token={token}
          categories={lookups.data.categories}
          close={() => setModal(null)}
          apply={apply}
        />
      )}
    </>
  );
}
function Suggestions({ report, token, places }) {
  const { t, zh, language } = useLocale();

  const inventory = useData("found-items", token);
  return (
    <Load state={inventory} label={t("Finding available items")}>
      {(items) => {
        const rows = findMatches(report, items, places);
        if (!rows.length)
          return (
            <Empty
              icon="search"
              title={t("No close matches yet")}
              action={
                <a
                  className="button"
                  href={"#/browse?category=" + report.category_id}
                >
                  {t("Browse this category")}
                </a>
              }
            >
              {t(
                "Try a wider search or check back after new items are posted.",
              )}
            </Empty>
          );
        return (
          <div className="suggestions">
            <p role="status">
              {zh
                ? "找到 " + rows.length + " 件可能匹配的物品"
                : rows.length +
                  (rows.length === 1 ? " possible match" : " possible matches")}
            </p>
            {rows.map(({ item, reasons }) => (
              <a
                className="suggestion"
                key={item.id}
                href={"#/item/" + item.id + "?from=matches&report=" + report.id}
              >
                <Photo item={item} />
                <div>
                  <small>
                    {ref(item.id)} · {day(item.date, language)}
                    {item.event_time && " · " + item.event_time}
                  </small>
                  <h2>{item.title}</h2>
                  <p>
                    {t(item.building)} · {t(item.room)}
                    {item.location_note && " · " + item.location_note}
                  </p>
                  <p className="match-why">{reasons.map(t).join(" · ")}</p>
                </div>
                <span>{t("View item")}</span>
              </a>
            ))}
          </div>
        );
      }}
    </Load>
  );
}
export function Matches({ token, places, params }) {
  const { t, language } = useLocale();

  const reports = useData("lost-reports", token);
  return (
    <div className="narrow match-page">
      <PageTitle title={t("Possible matches")} tag={t("My lost reports")}>
        {t(
          "See available items in the same category found on or after the loss date. Suggestions share a location or a word in the item name.",
        )}
      </PageTitle>
      <Load state={reports} label={t("Loading your lost reports")}>
        {(all) => {
          const open = all.filter((r) => r.status === "Missing");
          if (!open.length)
            return (
              <Empty
                icon="search"
                title={t("No open lost reports")}
                action={
                  <div className="buttons">
                    <a className="button primary" href="#/report?kind=lost">
                      {t("Report a lost item")}
                    </a>
                    <a className="button" href="#/browse">
                      {t("Browse items")}
                    </a>
                  </div>
                }
              >
                {t(
                  "File a private lost report to compare it with found items.",
                )}
              </Empty>
            );
          const report =
            open.find((r) => String(r.id) === params.get("report")) || open[0];
          return (
            <>
              <div className="paper match-source">
                <label>
                  {t("Lost report")}
                  <select
                    value={report.id}
                    onChange={(e) => {
                      window.location.hash =
                        "/matches?report=" + e.target.value;
                    }}
                  >
                    {open.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title} · {t(r.building)} · {day(r.date, language)}
                      </option>
                    ))}
                  </select>
                </label>
                <a className="text" href="#/activity?tab=lost">
                  {t("Manage reports")}
                </a>
              </div>
              <ReportSummary record={report} places={places} />
              <Suggestions {...{ token, report, places }} />
              <p className="match-note">
                {t(
                  "Only you can see your suggestions. Desk staff verify ownership after you submit a claim.",
                )}
              </p>
            </>
          );
        }}
      </Load>
    </div>
  );
}
