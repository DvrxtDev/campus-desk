import { useLocale } from "../locale.jsx";
import { auditDetail } from "../translate.js";
import React, { useState, useRef, useEffect } from "react";
import { request, useData } from "../client.js";
import { Load, PageTitle, ErrorText, useAction, useReveal } from "../ui.jsx";

function StaffEditor({ account, desks, close, done, token }) {
  const { t } = useLocale();

  const dialog = useRef(null);
  const action = useAction();
  const [chosen, setChosen] = useState(account?.desks || []);
  const [active, setActive] = useState(account?.active ?? true);
  useEffect(() => {
    const el = dialog.current;
    const previous = document.activeElement;
    el.showModal();
    return () => {
      el.close();
      previous?.focus();
    };
  }, []);
  const changed =
    !account ||
    account.active !== active ||
    [...chosen].sort().join() !== [...account.desks].sort().join();
  function submit(e) {
    e.preventDefault();
    if (action.busy || !chosen.length || !changed) return;
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    action.run(async () => {
      await request(
        "admin/staff" + (account ? "/" + account.id : ""),
        token,
        account ? "PATCH" : "POST",
        { ...fields, desks: chosen, active, revision: account?.revision },
      );
      done([
        account?.name || fields.name,
        account
          ? active
            ? " · Access updated"
            : " · Account deactivated"
          : " · Staff account created",
      ]);
    });
  }
  return (
    <dialog
      className="access-dialog"
      ref={dialog}
      aria-labelledby="access-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!action.busy) close();
      }}
    >
      <form onSubmit={submit}>
        <h2 id="access-title">
          {account ? t("Edit staff access") : t("Add desk staff")}
        </h2>
        {account ? (
          <p>
            <strong>{account.name}</strong>
            <br />
            {account.email}
          </p>
        ) : (
          <>
            <label>
              {t("Full name")}
              <input
                name="name"
                required
                minLength={2}
                maxLength={60}
                autoComplete="off"
              />
            </label>
            <label>
              {t("Project email")}
              <input
                name="email"
                type="email"
                required
                maxLength={200}
                autoComplete="off"
              />
            </label>
            <label>
              {t("Project password")}
              <input
                name="password"
                required
                type="password"
                minLength={10}
                autoComplete="new-password"
                placeholder={t("At least 10 characters")}
              />
            </label>
            <small>
              {t("Use a fictional email and a password unique to this demo.")}
            </small>
          </>
        )}
        <fieldset>
          <legend>{t("Assigned desks")}</legend>
          {desks.map((d) => (
            <label className="check-row" key={d.id}>
              <input
                type="checkbox"
                checked={chosen.includes(d.id)}
                onChange={(e) =>
                  setChosen(
                    e.target.checked
                      ? [...chosen, d.id]
                      : chosen.filter((id) => id !== d.id),
                  )
                }
              />
              {t(d.name)}
            </label>
          ))}
          {!chosen.length && <small>{t("Choose at least one desk.")}</small>}
        </fieldset>
        {account && (
          <>
            <label>
              {t("Account status")}
              <select
                value={active ? "active" : "inactive"}
                onChange={(e) => setActive(e.target.value === "active")}
              >
                <option value="active">{t("Active")}</option>
                <option value="inactive">{t("Inactive")}</option>
              </select>
            </label>
            <small>
              {active
                ? t(
                    "Saving changes signs this staff member out. They can sign back in with their new permissions.",
                  )
                : t(
                    "Deactivating signs this staff member out and blocks sign-in. Their history stays intact.",
                  )}
            </small>
          </>
        )}
        <ErrorText>{action.error}</ErrorText>
        <div className="buttons">
          <button type="button" onClick={close} disabled={action.busy}>
            {t("Cancel")}
          </button>
          <button
            type="submit"
            className={active ? "primary" : "destructive"}
            disabled={action.busy || !chosen.length || !changed}
          >
            {action.busy
              ? t("Saving…")
              : !account
                ? t("Add staff")
                : !active && account.active
                  ? t("Deactivate account")
                  : t("Save changes")}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function Roster({ token }) {
  const { t } = useLocale();

  const state = useData("admin/staff", token);
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState("");
  const noticePlace = useReveal(notice);
  const [desk, setDesk] = useState("");
  const [filter, setFilter] = useState("");
  return (
    <Load state={state} label={t("Loading desk assignments")}>
      {(data) => {
        const list = data.staff.filter(
          (a) =>
            (!desk || a.desks.includes(Number(desk))) &&
            (a.name + " " + a.email)
              .toLowerCase()
              .includes(filter.trim().toLowerCase()),
        );
        return (
          <>
            <div className="desk-stats">
              {data.desks.map((d) => {
                const count = data.staff.filter(
                  (s) => s.active && s.desks.includes(d.id),
                ).length;
                return (
                  <section key={d.id}>
                    <h2>{t(d.name)}</h2>
                    <p>
                      <strong>{count}</strong> {t("active staff")}{" "}
                      <span>·</span> <strong>{d.pending}</strong>{" "}
                      {t("pending claims")} <span>·</span>{" "}
                      <strong>{d.ready}</strong> {t("ready for pickup")}
                    </p>
                  </section>
                );
              })}
            </div>
            <div role="status">
              {notice && (
                <p className="callout notice" ref={noticePlace}>
                  {notice[0]}
                  {t(notice[1])}
                </p>
              )}
            </div>
            <div className="roster-tools">
              <input
                type="search"
                aria-label={t("Search staff")}
                placeholder={t("Search by name or email")}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
              <select
                aria-label={t("Filter by desk")}
                value={desk}
                onChange={(e) => setDesk(e.target.value)}
              >
                <option value="">{t("All desks")}</option>
                {data.desks.map((d) => (
                  <option value={d.id} key={d.id}>
                    {t(d.name)}
                  </option>
                ))}
              </select>
              <button className="primary" onClick={() => setEditing("new")}>
                {t("Add staff")}
              </button>
            </div>
            <div className="access-list">
              <div className="access-row access-head" aria-hidden="true">
                <span>{t("Desk staff")}</span>
                <span>{t("Assigned desks")}</span>
                <span>{t("Status")}</span>
                <span>{t("Access")}</span>
              </div>
              {list.map((account) => (
                <div className="access-row" key={account.id}>
                  <div>
                    <strong>{account.name}</strong>
                    <small>{account.email}</small>
                  </div>
                  <span>
                    {data.desks
                      .filter((d) => account.desks.includes(d.id))
                      .map((d) => t(d.name))
                      .join(" · ")}
                  </span>
                  <span className={account.active ? "is-active" : ""}>
                    {account.active ? t("Active") : t("Inactive")}
                  </span>
                  <button
                    className="text"
                    aria-label={t("Edit access for ") + account.name}
                    onClick={() => setEditing(account)}
                  >
                    {t("Edit access")}
                  </button>
                </div>
              ))}
              {!list.length && <p>{t("No staff match your filters.")}</p>}
            </div>
            <p className="desk-footnote">
              {t(
                "These collection desks are examples for the student project. Administrators can work across both campuses.",
              )}
            </p>
            {editing && (
              <StaffEditor
                token={token}
                account={editing === "new" ? null : editing}
                desks={data.desks}
                close={() => setEditing(null)}
                done={(message) => {
                  setNotice(message);
                  setEditing(null);
                  setDesk("");
                  setFilter("");
                  state.reload();
                }}
              />
            )}
          </>
        );
      }}
    </Load>
  );
}

function Audit({ token }) {
  const { t, zh } = useLocale();

  const [pages, setPages] = useState([]);
  const state = useData(
    "admin/audit" + (pages.length ? "?before=" + pages.at(-1) : ""),
    token,
  );
  return (
    <Load state={state} label={t("Loading audit history")}>
      {({ events, more }) => (
        <>
          <div className="access-list">
            <div
              className="access-row audit-row access-head"
              aria-hidden="true"
            >
              <span>{t("When · China time")}</span>
              <span>{t("Action")}</span>
              <span>{t("Record")}</span>
              <span>{t("Performed by")}</span>
            </div>
            {events.map((e) => (
              <div className="access-row audit-row" key={e.id}>
                <time dateTime={e.created_at}>
                  {new Date(e.created_at).toLocaleString(
                    zh ? "zh-CN" : "en-GB",
                    {
                      dateStyle: "medium",
                      timeStyle: "short",
                      timeZone: "Asia/Shanghai",
                    },
                  )}
                </time>
                <div>
                  <strong>{t(e.event)}</strong>
                  {e.detail && <small>{auditDetail(e.detail, t)}</small>}
                </div>
                <span>
                  {t(e.entity)} #{e.target_id}
                </span>
                <span>{e.actor}</span>
              </div>
            ))}
            {!events.length && (
              <p>
                {t(
                  "No activity recorded yet. New staff changes, reports, claims and pickups will appear here.",
                )}
              </p>
            )}
          </div>
          {(pages.length > 0 || more) && (
            <div className="buttons">
              <button
                disabled={!pages.length}
                onClick={() => setPages(pages.slice(0, -1))}
              >
                {t("Newer")}
              </button>
              <button
                disabled={!more}
                onClick={() => setPages([...pages, events.at(-1).id])}
              >
                {t("Older")}
              </button>
            </div>
          )}
          <p className="desk-footnote">
            {t(
              "The log starts with this release. It excludes passwords, photos and private evidence.",
            )}
          </p>
        </>
      )}
    </Load>
  );
}

export function Management({ token, params }) {
  const { t } = useLocale();

  const audit = params.get("view") === "audit";
  const [refresh, setRefresh] = useState(0);
  return (
    <section className="management">
      <PageTitle
        title={audit ? t("Audit history") : t("Staff & desks")}
        tag={t("Administration")}
        action={
          <button onClick={() => setRefresh(refresh + 1)}>
            {t("Refresh")}
          </button>
        }
      >
        {audit
          ? t(
              "Review changes to staff access, reports, claims and collections.",
            )
          : t("Assign desk staff and manage access to each campus queue.")}
      </PageTitle>
      <div className="tabs">
        <a
          className={!audit ? "active" : ""}
          aria-current={!audit ? "page" : undefined}
          href="#/admin"
        >
          {t("Staff & desks")}
        </a>
        <a
          className={audit ? "active" : ""}
          aria-current={audit ? "page" : undefined}
          href="#/admin?view=audit"
        >
          {t("Audit history")}
        </a>
      </div>
      {audit ? (
        <Audit key={refresh} token={token} />
      ) : (
        <Roster key={refresh} token={token} />
      )}
    </section>
  );
}
