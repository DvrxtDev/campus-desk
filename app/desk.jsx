"use client";
import {
  ReportTime,
  OtherLocations,
  ReportSummary,
  readReport,
} from "./reporting.jsx";
import { useLocale, LocaleProvider } from "./locale.jsx";
import React, { useEffect, useRef, useState } from "react";

import { request, useData, useStoredState, today, ref, time, day } from "./client.js";
import {
  Photo,
  ConfirmDialog,
  Icon,
  Status,
  ErrorText,
  Load,
  PageTitle,
  useAction,
} from "./ui.jsx";
import { Upload } from "./upload.jsx";
import { PlaceField, ViewPlace } from "./places.jsx";
import { Matches } from "./shortcuts.jsx";
import { SpatialMap } from "./views/spatial.jsx";
import { Portal, CampusFooter } from "./portal.jsx";
import { Browse } from "./views/inventory.jsx";
import { Item } from "./views/item.jsx";
import { Management } from "./views/management.jsx";
import { StaffDesk } from "./views/staff.jsx";
import { Operations } from "./views/operations.jsx";
import { Notifications } from "./views/notifications.jsx";
import { ClaimTimeline, PickupPass } from "./verification.jsx";

function go(path) {
  location.hash = "/" + path;
}
function parseSession(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
function Account({ onSignIn }) {
  const { t } = useLocale();

  const info = useData("info");
  const [create, setCreate] = useState(false);
  const action = useAction();
  function submit(mode, body) {
    action.run(async () =>
      onSignIn(await request("auth/" + mode, null, "POST", body)),
    );
  }
  return (
    <div className="auth">
      <section className="auth-form">
        <div className="auth-inner">
          <p className="eyebrow">{t("Student project")}</p>
          <h1>{create ? t("Create an account") : t("Sign in")}</h1>
          <p>
            {create
              ? t(
                  "Create a demo account using a new password. Do not use your university password.",
                )
              : t(
                  "Use a demo account below. This project is separate from NUIST sign-in.",
                )}
          </p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              submit(
                create ? "register" : "login",
                Object.fromEntries(new FormData(event.currentTarget)),
              );
            }}
          >
            {create && (
              <label>
                {t("Name")}
                <input
                  name="name"
                  required
                  minLength="2"
                  maxLength="60"
                  autoComplete="name"
                />
              </label>
            )}
            <label>
              {t("Project email")}
              <input
                name="email"
                type="email"
                required
                autoComplete="username"
                maxLength="200"
              />
            </label>
            <label>
              {t("Password")}
              <input
                name="password"
                placeholder={create ? t("At least 8 characters") : undefined}
                type="password"
                required
                minLength="8"
                autoComplete={create ? "new-password" : "current-password"}
              />
            </label>
            <ErrorText>{action.error}</ErrorText>
            <button className="primary" disabled={action.busy}>
              {create ? t("Create account") : t("Sign in")}
            </button>
          </form>
          <button className="text" onClick={() => setCreate(!create)}>
            {create ? t("Back to sign in") : t("Create a student account")}
          </button>
          {info.data?.demo && (
            <aside className="demo-switch">
              <strong>{t("Demo accounts")}</strong>
              <p>{t("Shared classroom demo. Use fictional data only.")}</p>
              <div className="buttons">
                {[
                  ["student", "Try student"],
                  ["operator", "Try desk staff"],
                  ["desk", "Try administrator"],
                ].map(([email, label]) => (
                  <button
                    key={email}
                    disabled={action.busy}
                    onClick={() =>
                      submit("login", {
                        email: email + "@demo.test",
                        password: "Campus2026!",
                      })
                    }
                  >
                    {t(label)}
                  </button>
                ))}
              </div>
            </aside>
          )}
        </div>
      </section>
    </div>
  );
}

function Editor({ token, params, lookups, admin }) {
  const { t } = useLocale();

  const kind = !admin && params.get("kind") === "lost" ? "lost" : "found";
  const id = params.get("id");
  const resource = kind === "lost" ? "lost-reports" : "found-items";
  const record = useData(id ? resource + "/" + id : "info", token);
  const action = useAction();
  const [image, setImage] = useState();
  const [processing, setProcessing] = useState(false);
  const [remove, setRemove] = useState(false);
  const [duplicate, setDuplicate] = useState(null);
  async function save(body) {
    try {
      const result = await request(
        id ? resource + "/" + id : resource,
        token,
        id ? "PATCH" : "POST",
        body,
      );
      go(kind === "lost" ? "activity?tab=lost" : "item/" + result.id);
    } catch (error) {
      if (error.data?.code === "POSSIBLE_DUPLICATE") {
        setDuplicate({ body, ...error.data.duplicate });
        return;
      }
      throw error;
    }
  }
  return (
    <div className="narrow">
      <PageTitle
        tag={id ? t("MANAGE RECORD") : t("NEW REPORT")}
        title={
          id
            ? kind === "lost"
              ? t("Edit lost report")
              : t("Edit found listing")
            : kind === "lost"
              ? t("Report a missing item")
              : t("Report a found item")
        }
      >
        {kind === "lost"
          ? t(
              "Only you can see this report. You can search for matches from My activity.",
            )
          : t(
              "Share enough for someone to recognize it. Save unique marks or contents for the desk to check.",
            )}
      </PageTitle>
      {!id && !admin && (
        <div className="tabs">
          <a
            className={kind === "lost" ? "active" : ""}
            href="#/report?kind=lost"
          >
            {t("I lost an item")}
          </a>
          <a
            className={kind === "found" ? "active" : ""}
            href="#/report?kind=found"
          >
            {t("I found an item")}
          </a>
        </div>
      )}
      <Load state={record}>
        {(old) =>
          id && admin && !old.can_manage ? (
            <p>{t("This item is managed by another desk.")}</p>
          ) : (
            <form
              className="paper"
              onSubmit={(event) => {
                event.preventDefault();
                const body = Object.fromEntries(
                  new FormData(event.currentTarget),
                );
                if (processing) return;
                readReport(body, kind === "lost");
                body.image = image;
                body.pin_x = body.pin_x ? Number(body.pin_x) : null;
                body.pin_y = body.pin_y ? Number(body.pin_y) : null;
                if (
                  !body.location_id ||
                  body.alternatives?.some((p) => !p.location_id)
                ) {
                  action.run(async () => {
                    throw new Error("Choose a location from the list or map.");
                  });
                  return;
                }
                action.run(() => save(body));
              }}
            >
              <label>
                {t("Item name")}
                <input
                  name="title"
                  defaultValue={old.title}
                  minLength="2"
                  maxLength="90"
                  required
                />
              </label>
              <label>
                {kind === "lost"
                  ? t("Private description")
                  : t("Public description")}
                <textarea
                  name="details"
                  defaultValue={old.details}
                  minLength="3"
                  maxLength="800"
                  rows="4"
                  required
                />
              </label>
              <div className="form-columns">
                <label>
                  {t("Category")}
                  <select
                    name="category_id"
                    defaultValue={old.category_id || ""}
                    required
                  >
                    <option value="" disabled>
                      {t("Choose a category")}
                    </option>
                    {lookups.categories.map((c) => (
                      <option value={c.id} key={c.id}>
                        {t(c.name)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {kind === "lost" ? t("Date lost") : t("Date found")}
                  <input
                    name="date"
                    type="date"
                    defaultValue={old.date || (kind === "lost" ? "" : today())}
                    min="1900-01-01"
                    max={today()}
                    required
                  />
                </label>
              </div>
              <ReportTime record={old} lost={kind === "lost"} />
              <PlaceField places={lookups.locations} record={old} />
              <label>
                {t("Room or landmark (optional)")}
                <input
                  name="location_note"
                  maxLength={90}
                  placeholder={t("e.g. C201, next to the north entrance")}
                  defaultValue={old.location_note || ""}
                />
              </label>
              {kind === "lost" && (
                <OtherLocations record={old} places={lookups.locations} />
              )}
              <Upload
                record={old}
                privatePhoto={kind === "lost"}
                image={image}
                setImage={setImage}
                processing={processing}
                setProcessing={setProcessing}
              />
              <ErrorText>{action.error}</ErrorText>
              <div className="buttons">
                <button
                  className="primary"
                  disabled={action.busy || processing}
                >
                  {id ? t("Save changes") : t("Save report")}
                </button>
                {id && (
                  <button
                    type="button"
                    className="danger"
                    disabled={action.busy}
                    onClick={() => setRemove(true)}
                  >
                    {t("Delete record")}
                  </button>
                )}
              </div>
            </form>
          )
        }
      </Load>
      {remove && (
        <ConfirmDialog
          title={t("Delete this report?")}
          label={t("Delete record")}
          danger
          busy={action.busy}
          onClose={() => setRemove(false)}
          onConfirm={() =>
            action.run(async () => {
              try {
                await request(resource + "/" + id, token, "DELETE");
                go(kind === "lost" ? "activity?tab=lost" : "browse");
              } finally {
                setRemove(false);
              }
            })
          }
        >
          <p>
            {t("The report will be removed from")}{" "}
            {kind === "lost" ? t("your activity") : t("the inventory")}.
          </p>
        </ConfirmDialog>
      )}
      {duplicate && (
        <ConfirmDialog
          title={t("Possible duplicate report")}
          label={t("Save another report")}
          busy={action.busy}
          onClose={() => setDuplicate(null)}
          onConfirm={() =>
            action.run(async () => {
              try {
                await save({ ...duplicate.body, duplicate_override: true });
              } finally {
                setDuplicate(null);
              }
            })
          }
        >
          <p>
            {t(
              "You already reported a similar item at this location around the same date.",
            )}
          </p>
          <p>
            <strong>{duplicate.title}</strong> · {duplicate.date}
          </p>
          <a
            className="text"
            href={
              duplicate.kind === "lost"
                ? "#/report?kind=lost&id=" + duplicate.id
                : "#/item/" + duplicate.id
            }
          >
            {t("Open existing report")}
          </a>
        </ConfirmDialog>
      )}
    </div>
  );
}

function Activity({ params, token, places }) {
  const { t, language } = useLocale();

  const tab = ["lost", "found"].includes(params.get("tab"))
    ? params.get("tab")
    : "claims";
  const isClaim = tab === "claims";
  const state = useData(
    isClaim ? "claims" : tab === "lost" ? "lost-reports" : "found-items?mine=1",
    token,
  );
  const action = useAction();
  const [edit, setEdit] = useState(null);
  const [withdraw, setWithdraw] = useState(null);
  async function changeClaim(claim, method, body) {
    try {
      await request("claims/" + claim.id, token, method, {
        ...body,
        revision: claim.revision,
      });
      state.reload();
    } catch (error) {
      if (error.status === 409) state.reload();
      throw error;
    }
  }
  const viewStatus = (claim) => {
    if (claim.decision === "Approved") return claim.status;
    if (claim.decision === "Pending" && claim.verification_state !== "Submitted")
      return claim.verification_state;
    return claim.decision;
  };
  return (
    <>
      <PageTitle tag={t("Student workspace")} title={t("My activity")}>
        {t("Check claim progress and manage your reports.")}
      </PageTitle>
      <div className="tabs">
        {[
          ["claims", "Claims"],
          ["lost", "Lost reports"],
          ["found", "Found listings"],
        ].map(([key, label]) => (
          <a
            href={"#/activity?tab=" + key}
            key={key}
            className={tab === key ? "active" : ""}
            aria-current={tab === key ? "page" : undefined}
          >
            {t(label)}
          </a>
        ))}
      </div>
      {params.has("sent") && (
        <p className="callout notice" role="status">
          {t("Claim submitted. You can follow its progress here.")}
        </p>
      )}
      <ErrorText>{action.error}</ErrorText>
      <Load state={state}>
        {(records) =>
          !records.length ? (
            <div className="empty">
              <h3>
                {isClaim
                  ? t("No claims yet")
                  : tab === "lost"
                    ? t("No lost reports yet")
                    : t("No found listings yet")}
              </h3>
              <a
                href={isClaim ? "#/browse" : "#/report?kind=" + tab}
                className="button"
              >
                {isClaim ? t("Browse inventory") : t("Create a report")}
              </a>
            </div>
          ) : (
            <div className="list">
              {records.map((record) => (
                <article key={record.id} className="paper record">
                  <div className="card-meta">
                    <small>
                      {isClaim
                        ? ref(record.item_id)
                        : tab === "found"
                          ? ref(record.id)
                          : t(record.category)}{" "}
                      ·{" "}
                      {isClaim
                        ? t("Claim")
                        : tab === "lost"
                          ? t("Lost report")
                          : t("Found listing")}
                    </small>
                    <Status
                      value={isClaim ? viewStatus(record) : record.status}
                    />
                  </div>
                  <div className="record-name">
                    <Photo item={record} />
                    <div>
                      <h2>{record.title}</h2>
                      <p>
                        {t(record.building)} · {t(record.room)}
                        {record.location_note && " · " + record.location_note}
                        {(isClaim || !record.event_time) && " · "}
                        {isClaim
                          ? time(record.created_at, language)
                          : record.event_time
                            ? null
                            : day(record.date, language)}
                      </p>
                      <ViewPlace places={places} record={record} />
                      {!isClaim && (
                        <ReportSummary record={record} places={places} />
                      )}
                    </div>
                  </div>
                  {isClaim && record.decision !== "Rejected" && (
                    <ClaimProgress status={viewStatus(record)} />
                  )}
                  {isClaim && record.decision === "Pending" && record.verification_state === "Submitted" && (
                    <p className="record-note">
                      {t("Desk staff are reviewing your ownership evidence.")}
                    </p>
                  )}
                  {isClaim && record.verification_state === "More proof requested" && (
                    <section className="verification-request">
                      <p className="eyebrow">{t("ADDITIONAL PROOF REQUEST")}</p>
                      <h3>{t("The desk needs one more detail")}</h3>
                      <p>{record.proof_request}</p>
                      {!record.proof_response && (
                        <form
                          onSubmit={(event) => {
                            event.preventDefault();
                            const proof_response = new FormData(event.currentTarget).get("proof_response");
                            action.run(() => changeClaim(record, "PATCH", { proof_response }));
                          }}
                        >
                          <label>
                            {t("Your private response")}
                            <textarea name="proof_response" rows="3" minLength="3" maxLength="600" required />
                          </label>
                          <button className="primary" disabled={action.busy}>{t("Send additional proof")}</button>
                        </form>
                      )}
                    </section>
                  )}
                  {isClaim && record.verification_state === "In-person check" && (
                    <section className="verification-request in-person">
                      <p className="eyebrow">{t("IN-PERSON CHECK")}</p>
                      <h3>{t("Visit the collection desk")}</h3>
                      <p>{record.proof_request}</p>
                    </section>
                  )}
                  {isClaim && record.decision === "Rejected" && (
                    <p className="record-note">
                      {t("Desk staff declined this claim.")}
                    </p>
                  )}
                  {record.collected_at && (
                    <p className="record-note">
                      {t("Collected")} {time(record.collected_at, language)}{" "}
                      {t("· China Standard Time")}
                    </p>
                  )}
                  {isClaim && viewStatus(record) === "Ready for pickup" && (
                    <p className="record-note">
                      {t("Collection desk")}: {t(record.desk_name)} ·{" "}
                      {t(
                        "Collect this item at the campus property desk. Bring your student ID.",
                      )}
                    </p>
                  )}
                  {isClaim && viewStatus(record) === "Awaiting intake" && <p className="record-note">{t("The desk has not received this item yet.")}</p>}
                  {isClaim && <PickupPass claim={record} />}
                  {isClaim && (
                    <p className="proof">
                      <strong>{t("Your evidence")}</strong>
                      <br />
                      {record.evidence}
                    </p>
                  )}
                  {isClaim && record.proof_response && (
                    <p className="proof">
                      <strong>{t("Additional proof")}</strong><br />
                      {record.proof_response}
                    </p>
                  )}
                  {isClaim && <ClaimTimeline claim={record} />}
                  {isClaim && edit === record.id && (
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        const evidence = new FormData(event.currentTarget).get(
                          "evidence",
                        );
                        action.run(async () => {
                          await changeClaim(record, "PATCH", { evidence });
                          setEdit(null);
                        });
                      }}
                    >
                      <label>
                        {t("Private ownership evidence")}
                        <textarea
                          name="evidence"
                          rows="3"
                          required
                          minLength="3"
                          maxLength="600"
                          defaultValue={record.evidence}
                        />
                      </label>
                      <div className="buttons">
                        <button className="primary" disabled={action.busy}>
                          {t("Save evidence")}
                        </button>
                        <button type="button" onClick={() => setEdit(null)}>
                          {t("Cancel")}
                        </button>
                      </div>
                    </form>
                  )}
                  {tab === "lost" && record.status === "Missing" && record.returned_item && (
                    <p className="record-note">
                      <a href={"#/item/" + record.returned_item}>
                        {ref(record.returned_item)}
                      </a>{" "}
                      {t("was returned to you. Mark this report as recovered if it was the missing item.")}
                    </p>
                  )}
                  <div className="buttons">
                    {isClaim && (
                      <a href={"#/item/" + record.item_id} className="button">
                        {t("View item")}
                      </a>
                    )}
                    {isClaim && record.decision === "Pending" && (
                      <>
                        {edit !== record.id && !["More proof requested", "In-person check"].includes(record.verification_state) && (
                          <button onClick={() => setEdit(record.id)}>
                            {t("Edit evidence")}
                          </button>
                        )}
                        <button
                          className="danger"
                          disabled={action.busy}
                          onClick={() => setWithdraw(record)}
                        >
                          {t("Withdraw claim")}
                        </button>
                      </>
                    )}
                    {!isClaim && !record.locked && (
                      <a
                        href={"#/report?kind=" + tab + "&id=" + record.id}
                        className="button"
                      >
                        {t("Edit report")}
                      </a>
                    )}
                    {tab === "found" && Boolean(record.locked) && (
                      <a className="button" href={"#/item/" + record.id}>
                        {t("View listing")}
                      </a>
                    )}
                    {tab === "lost" && (
                      <>
                        {record.status === "Missing" && (
                          <a
                            className="button primary"
                            href={"#/matches?report=" + record.id}
                          >
                            {t("Possible matches")}
                          </a>
                        )}
                        <a
                          href={
                            "#/browse?category=" +
                            record.category_id +
                            "&location=" +
                            record.location_id
                          }
                          className="button"
                        >
                          {t("Search inventory")}
                        </a>
                        <button
                          disabled={action.busy}
                          onClick={() =>
                            action.run(async () => {
                              await request(
                                "lost-reports/" + record.id,
                                token,
                                "PATCH",
                                { recovered: record.status !== "Recovered" },
                              );
                              state.reload();
                            })
                          }
                        >
                          {record.status === "Recovered"
                            ? t("Reopen report")
                            : t("Mark recovered")}
                        </button>
                      </>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )
        }
      </Load>
      {withdraw && (
        <ConfirmDialog
          title={t("Withdraw your claim?")}
          label={t("Withdraw claim")}
          danger
          busy={action.busy}
          onClose={() => setWithdraw(null)}
          onConfirm={() =>
            action.run(async () => {
              try {
                await changeClaim(withdraw, "DELETE");
              } finally {
                setWithdraw(null);
              }
            })
          }
        >
          <p>
            {t("Desk staff will stop reviewing your claim for")}{" "}
            <strong>{withdraw.title}</strong>.
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}

function ClaimProgress({ status }) {
  const { t } = useLocale();

  const steps = ["Submitted", "Ready for pickup", "Returned"];
  const current =
    status === "Returned" ? 2 : status === "Ready for pickup" ? 1 : 0;
  return (
    <ol className="claim-progress" aria-label={t("Claim progress")}>
      {steps.map((step, index) => (
        <li
          key={t(step)}
          className={
            index < current ? "complete" : index === current ? "active" : ""
          }
          aria-current={index === current ? "step" : undefined}
        >
          <span className="step-dot" aria-hidden="true">
            {index < current ? <Icon name="check" size={12} /> : index + 1}
          </span>
          {t(step)}
        </li>
      ))}
    </ol>
  );
}

function Guide() {
  const { t } = useLocale();

  return (
    <article className="narrow guide">
      <PageTitle title={t("How it works")} tag={t("NUIST property desk")}>
        {t("From a missing item to a confirmed pickup.")}
      </PageTitle>
      <section>
        <h2>{t("Looking for something?")}</h2>
        <p>
          {t(
            "Search the inventory by item, room or reference number. For a report, type a location or select it on the campus map. You can add a room number after choosing a building. If nothing matches, save a private lost report. Open Possible matches to see items found on or after the loss date that share the category and a location or similar name.",
          )}
        </p>
        <div className="buttons">
          <a className="button primary" href="#/browse">
            {t("Browse items")}
          </a>
          <a className="button" href="#/report?kind=lost">
            {t("Report a lost item")}
          </a>
        </div>
      </section>
      <section>
        <h2>{t("Found someone’s belongings?")}</h2>
        <p>
          {t(
            "Post the item name, date and location. Leave out personal information and unique markings so the desk can verify the owner. Hand the item to the campus property desk.",
          )}
        </p>
        <a className="text" href="#/report?kind=found">
          {t("Report a found item")}
        </a>
      </section>
      <section>
        <h2>{t("Recognize an item?")}</h2>
        <p>
          {t(
            "Open the listing and submit a detail the desk can check privately. You can edit or withdraw your claim while it’s pending. Check My activity for the decision.",
          )}
        </p>
        <p>
          {t(
            "When your claim says “Ready for pickup”, take your student ID to the campus property desk. The “Returned” status confirms that staff recorded the handover.",
          )}
        </p>
        <a className="text" href="#/activity">
          {t("View my activity")}
        </a>
      </section>
    </article>
  );
}

function Workspace({ session, closeSession, signIn }) {
  const { t } = useLocale();

  const [hash, setHash] = useState("");
  const main = useRef(null);
  const action = useAction();
  useEffect(() => {
    const change = () => setHash(location.hash.slice(2));
    change();
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, []);
  const user = session?.user;
  const token = session?.token;
  const manager = user?.role === "admin";
  const admin = manager || user?.role === "staff";
  const [path, search] = hash.split("?");
  const params = new URLSearchParams(search);
  const [section = "browse", id] = (path || "browse").split("/");
  const needsSignIn =
    !user &&
    [
      "admin",
      "matches",
      "notifications",
      "activity",
      "report",
      "staff",
      "pickup",
      "operations",
    ].includes(section);
  const login = needsSignIn || (!user && section === "login");
  const lookups = useData("lookups", token);
  useEffect(() => {
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [path, login]);
  function finishLogin(value) {
    const next = needsSignIn ? hash : params.get("next");
    const staff = ["staff", "admin"].includes(value.user.role);
    const destination =
      next &&
      (!next.startsWith("admin") || value.user.role === "admin") &&
      /^(item\/\d+|browse|report|matches|notifications|activity|pickup|staff|admin|operations|campus-map)(\?|$)/.test(
        next,
      ) &&
      !(
        staff &&
        (next.startsWith("activity") ||
          next.startsWith("matches") ||
          next === "browse")
      )
        ? next
        : staff
          ? value.user.role === "admin"
            ? "admin"
            : "staff"
          : "browse";
    go(destination);
    signIn(value);
  }
  function content() {
    if (login || (!user && lookups.error && lookups.status === 401))
      return <Account onSignIn={finishLogin} />;
    if (section === "admin")
      return manager ? (
        <Management token={token} params={params} />
      ) : (
        <PageTitle title={t("Administrator access required")}>
          <a className="text" href="#/browse">
            {t("Return to found items")}
          </a>
        </PageTitle>
      );
    if (section === "help") return <Guide />;
    if (section === "campus-map") return <Load state={lookups} label={t("Loading locations")}>
      {data => <SpatialMap key={user?.id || "guest"} {...{token,user,admin}} places={data.locations} />}
    </Load>;
    if (section === "item")
      return (
        <Item
          places={lookups.data?.locations || []}
          key={id}
          token={token}
          id={id}
          admin={admin}
          params={params}
          navigate={go}
        />
      );
    if (!admin && section === "matches")
      return (
        <Load state={lookups} label={t("Loading locations")}>
          {(data) => (
            <Matches places={data.locations} token={token} params={params} />
          )}
        </Load>
      );
    if (!admin && section === "notifications")
      return <Notifications token={token} navigate={go} />;
    if (!admin && section === "activity")
      return (
        <Activity
          places={lookups.data?.locations || []}
          key={hash}
          params={params}
          token={token}
        />
      );
    if (admin && ["staff", "pickup"].includes(section))
      return (
        <StaffDesk
          key={section + ":" + params.get("item")}
          token={token}
          pickup={section === "pickup"}
          navigate={go}
          user={user}
          params={params}
        />
      );
    if (section === "operations")
      return admin ? <Operations token={token} params={params} navigate={go} /> : <PageTitle title={t("Desk staff only.")} />;
    return (
      <Load label={t("Loading categories and locations")} state={lookups}>
        {(data) =>
          section === "report" ? (
            <Editor
              key={hash}
              token={token}
              lookups={data}
              params={params}
              admin={admin}
            />
          ) : (
            <Browse
              token={token}
              params={params}
              lookups={data}
              admin={admin}
              navigate={go}
            />
          )
        }
      </Load>
    );
  }
  return (
    <div className="app-shell">
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          main.current.focus();
        }}
      >
        {t("Skip to content")}
      </a>
      <Portal
        {...{ user, admin, login, hash, section, token, lookups }}
        kind={params.get("kind")}
        busy={action.busy}
        signOut={() =>
          action.run(async () => {
            await request("auth/logout", token, "POST");
            closeSession();
            go("browse");
          })
        }
      />
      <main
        id="main-content"
        ref={main}
        tabIndex={-1}
        className="workspace wrap"
      >
        <ErrorText>{action.error}</ErrorText>
        {content()}
      </main>
      <CampusFooter />
    </div>
  );
}

export default function App() {
  const [raw, setSession] = useStoredState("sessionStorage", "campus-session");
  const session = React.useMemo(() => parseSession(raw), [raw]);
  useEffect(() => {
    function expired() {
      sessionStorage.removeItem("campus-session");
      setSession(null);
      const next = location.hash.slice(2);
      if (!next.startsWith("login"))
        go("login?next=" + encodeURIComponent(next));
    }
    addEventListener("session-ended", expired);
    return () => removeEventListener("session-ended", expired);
  }, [setSession]);
  return (
    <LocaleProvider>
      <Workspace
        session={session}
        closeSession={() => {
          sessionStorage.removeItem("campus-session");
          setSession(null);
        }}
        signIn={(value) => {
          const serialized = JSON.stringify(value);
          sessionStorage.setItem("campus-session", serialized);
          setSession(serialized);
        }}
      />
    </LocaleProvider>
  );
}
