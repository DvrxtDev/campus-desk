import Image from "next/image";
import { useLocale } from "./locale.jsx";
import React, { useState, useEffect } from "react";
import { Icon } from "./ui.jsx";

import { Shortcuts } from "./shortcuts.jsx";
import { useData } from "./client.js";

function NotificationLink({ token }) {
  const { t } = useLocale();
  const inbox = useData("notifications", token);
  const { reload } = inbox;
  useEffect(() => {
    window.addEventListener("matches-changed", reload);
    return () => window.removeEventListener("matches-changed", reload);
  }, [reload]);
  const unread = inbox.data?.unread || 0;
  return (
    <a
      className="inbox-link"
      href="#/notifications"
      aria-label={
        unread
          ? t("Match notifications") + " · " + unread
          : t("Match notifications")
      }
    >
      {t("Matches")}
      {unread > 0 && <b aria-hidden="true">{unread > 9 ? "9+" : unread}</b>}
    </a>
  );
}

export function Portal({
  section,
  token,
  lookups,
  login,
  admin,
  user,
  hash,
  kind,
  busy,
  signOut,
}) {
  const { t, zh, toggleLanguage } = useLocale();

  const [fixed, setFixed] = useState(false);
  const [menu, setMenu] = useState(false);
  const [find, setFind] = useState(false);
  useEffect(() => {
    function scroll() {
      setFixed(window.scrollY > 100);
    }
    scroll();
    window.addEventListener("scroll", scroll, { passive: true });
    return () => window.removeEventListener("scroll", scroll);
  }, []);
  useEffect(() => {
    function closeTools() {
      setFind(false);
      setMenu(false);
    }
    window.addEventListener("hashchange", closeTools);
    return () => window.removeEventListener("hashchange", closeTools);
  }, []);
  const items = [
    ["browse", "招领信息", "Found items"],
    ...(!admin ? [["report?kind=lost", "寻物登记", "Report lost"]] : []),
    ["report?kind=found", "拾物登记", "Report found"],
    ...(admin
      ? [
          ["staff", "认领审核", "Claim review"],
          ["pickup", "领取登记", "Pickup desk"],
          ["operations", "实物库存", "Physical inventory"],
        ]
      : [["activity", "我的记录", "My activity"]]),
    user?.role === "admin"
      ? ["admin", "人员管理", "Administration"]
      : ["help", "服务指南", "How it works"],
  ];
  const active =
    section === "item"
      ? "browse"
      : section === "report"
        ? "report?kind=" + (kind === "lost" && !admin ? "lost" : "found")
        : section;
  const current = items.find((item) => item[0] === active);
  const [crumbZh, crumbEn] = login
    ? ["账号登录", "Sign in"]
    : section === "item"
      ? ["物品详情", "Item details"]
      : section === "matches"
        ? ["失物匹配", "Possible matches"]
        : section === "campus-map"
          ? ["地图查找", "Map search"]
          : section === "notifications"
            ? ["匹配通知", "Match notifications"]
            : (current || items[0]).slice(1);
  return (
    <>
      <header
        className={
          "campus-head" +
          (fixed ? " fixed" : "") +
          (menu || find ? " open" : "")
        }
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setFind(false);
            setMenu(false);
          }
        }}
      >
        <a
          className="seal"
          href="#/browse"
          aria-label={t("Campus Lost and Found System home")}
        >
          <Image
            unoptimized
            loading="eager"
            src="/nuist/logo.png"
            alt="南京信息工程大学 · Nanjing University of Information Science and Technology"
            width="330"
            height="66"
          />
        </a>
        <div className="campus-tools">
          <div className="quick-links">
            <span>{t("Student project")}</span>
            {user ? (
              <>
                <span>
                  {user.name}
                  {admin
                    ? user.role === "admin"
                      ? t(" · Admin")
                      : t(" · Staff")
                    : ""}
                </span>
                <button disabled={busy} onClick={signOut}>
                  {t("Sign out")}
                </button>
                {user.role === "student" && <NotificationLink token={token} />}
              </>
            ) : (
              <a
                href={
                  "#/login" + (login ? "" : "?next=" + encodeURIComponent(hash))
                }
              >
                {t("Sign in")}
              </a>
            )}
            <button
              type="button"
              className="locale-switch"
              onClick={toggleLanguage}
              lang={zh ? "en" : "zh-CN"}
              aria-label={zh ? "Switch to English" : "切换到中文"}
            >
              {zh ? "EN" : "中文"}
            </button>
          </div>
          <Shortcuts
            {...{ hash, admin, menu, token, lookups }}
            closeMenu={() => setMenu(false)}
          />
        </div>
        <button
          className="mobile-toggle"
          aria-label={t("Shortcuts")}
          aria-expanded={menu}
          onClick={() => {
            setMenu(!menu);
            setFind(false);
          }}
        >
          {menu ? <Icon name="x" /> : <span>☰</span>}
        </button>
        <button
          className="magnifier"
          aria-label={t("Search found items")}
          aria-expanded={find}
          onClick={() => {
            setFind(!find);
            setMenu(false);
          }}
        >
          <Icon name={find ? "x" : "search"} size={23} />
        </button>
        {find && (
          <form
            className="fast-search"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              const q = e.currentTarget.elements.keyword.value.trim();
              location.hash =
                "/browse" + (q ? "?q=" + encodeURIComponent(q) : "");
              setFind(false);
              window.scrollTo(0, 0);
            }}
          >
            <input
              name="keyword"
              aria-label={t("Find an item")}
              placeholder={t("Item, room or ID")}
              maxLength={120}
              autoFocus
            />
            <button className="primary">{t("Search")}</button>
          </form>
        )}
      </header>
      <div
        className={"gateway" + (section !== "browse" || login ? " inner" : "")}
        lang="zh-CN"
      >
        <div className="wrap campus-title">
          <div>校园失物招领</div>
          <span lang="en">Campus Lost &amp; Found System</span>
          <nav
            className="crumb"
            lang={zh ? "zh-CN" : "en"}
            aria-label={t("Breadcrumb")}
          >
            <Image
              unoptimized
              loading="eager"
              src="/nuist/icon-weizhi.png"
              width={15}
              height={20}
              alt=""
            />
            <a
              href="https://www.nuist.edu.cn/"
              target="_blank"
              rel="noreferrer"
            >
              {zh ? "首页" : "Home"}
            </a>
            <span>&gt;</span>
            <a href="#/browse">{zh ? "失物招领" : "Lost & Found"}</a>
            <span>&gt;</span>
            {zh ? crumbZh : crumbEn}
          </nav>
        </div>
      </div>
      <nav className="ribbon wrap" aria-label={t("Property desk")}>
        {items.map(([route, cn, en]) => (
          <a
            key={route}
            href={"#/" + route}
            aria-current={active === route ? "page" : undefined}
          >
            <span lang="zh-CN">{cn}</span>
            <span>{en}</span>
          </a>
        ))}
      </nav>
    </>
  );
}

export function CampusFooter() {
  const { t } = useLocale();

  return (
    <footer className="campus-footer">
      <div className="wrap">
        <a href="https://www.nuist.edu.cn/" target="_blank" rel="noreferrer">
          <Image
            unoptimized
            loading="eager"
            src="/nuist/foot-logo.png"
            width="249"
            height="53"
            alt={t("Nanjing University of Information Science and Technology")}
          />
        </a>
        <div>
          <p lang="zh-CN">南京信息工程大学 · 校园失物招领</p>
          <p>{t("Student project · Unofficial demonstration")}</p>
        </div>
        <a href="#/help">{t("How it works")}</a>
      </div>
    </footer>
  );
}
