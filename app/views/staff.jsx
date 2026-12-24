import { useLocale } from "../locale.jsx";
import React, { useState } from "react";
import { request, useData, ref, time } from "../client.js";
import {
  Icon,
  Photo,
  Status,
  Empty,
  Load,
  ErrorText,
  ConfirmDialog,
  PageTitle,
  useAction,
  useReveal,
} from "../ui.jsx";
import { CategoryGuide, ClaimTimeline } from "../verification.jsx";

const ACTIONS = {
  approve: {
    label: "Approve claim",
    title: "Approve this claim?",
    path: "decision",
    body: { decision: "Approved" },
    done: "Claim approved. Pickup is available after physical intake.",
  },
  reject: {
    label: "Reject claim",
    title: "Reject this claim?",
    path: "decision",
    body: { decision: "Rejected" },
    done: "Claim rejected.",
    danger: true,
  },
  pickup: {
    label: "Record pickup",
    title: "Record this pickup?",
    path: "pickup",
    body: {},
    done: "Pickup recorded.",
  },
  check: {
    label: "Check code",
    title: "Check a used pickup code?",
    path: "pickup",
    body: {},
    done: "Pickup recorded.",
  },
  renew: {
    label: "Renew pickup pass",
    title: "Renew this pickup pass?",
    path: "renew-pass",
    body: {},
    done: "Pickup pass renewed.",
  },
  request: {
    label: "Send proof request",
    title: "Request additional proof",
    path: "request",
    done: "Proof request sent.",
  },
  inperson: {
    label: "Request in-person check",
    title: "Request an in-person check",
    path: "request",
    done: "In-person check requested.",
  },
};

export function StaffDesk({ token, pickup, params, user }) {
  const { t, zh, language } = useLocale();

  const view = ["all", "history"].includes(params.get("view"))
    ? params.get("view")
    : "open";
  function setView(next) {
    const q = new URLSearchParams(params);
    if (next === "open") q.delete("view");
    else q.set("view", next);
    window.location.hash =
      "/" + (pickup ? "pickup" : "staff") + (q.size ? "?" + q : "");
  }
  const state = useData("claims", token);
  const action = useAction();
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState("");
  const noticePlace = useReveal(notice);
  const [verificationNote, setVerificationNote] = useState("");
  const [pickupCode, setPickupCode] = useState("");
  const [checkedInPerson, setCheckedInPerson] = useState(false);
  const itemId = params.get("item");
  function closeDialog() {
    setSelected(null);
    setVerificationNote("");
    setPickupCode("");
    setCheckedInPerson(false);
  }
  const needsInPersonCheck =
    selected?.mode === "approve" &&
    selected.claim.verification_state === "In-person check";
  function perform() {
    const { claim, mode } = selected;
    const change = ACTIONS[mode];
    setNotice("");
    const body =
      change.path === "pickup"
        ? { pickup_code: pickupCode }
        : mode === "request" || mode === "inperson"
          ? {
              mode: mode === "inperson" ? "in_person" : "additional",
              question: verificationNote,
              revision: claim.revision,
            }
          : {
              ...change.body,
              revision: claim.revision,
              ...(mode === "approve" && checkedInPerson
                ? { in_person_confirmed: true }
                : {}),
            };
    action.run(async () => {
      try {
        await request(
          "claims/" + claim.id + "/" + change.path,
          token,
          "POST",
          body,
        );
        setNotice(change.done);
        if (mode === "pickup") setView("history");
      } finally {
        closeDialog();
        state.reload();
      }
    });
  }
  return (
    <>
      <PageTitle
        tag={
          user.role === "admin"
            ? t("All desks")
            : user.desks
                .map((d) => (d === 1 ? t("Main campus") : t("Jinniuhu")))
                .join(" · ") + (zh ? "服务点" : t(" desk"))
        }
        title={pickup ? t("Pickup desk") : t("Claim review")}
        action={
          <button className="button" onClick={state.reload}>
            {t("Refresh")}
          </button>
        }
      >
        {pickup
          ? t("Verify the claimant at the desk before recording handover.")
          : t(
              "Compare each claimant’s private evidence with the physical item.",
            )}
      </PageTitle>
      <div aria-live="polite">
        {notice && (
          <p className="callout notice" ref={noticePlace}>
            <Icon name="check" size={18} />
            {t(notice)}
          </p>
        )}
      </div>
      <ErrorText>{action.error}</ErrorText>
      <Load
        state={state}
        label={pickup ? t("Loading pickups") : t("Loading claims")}
      >
        {(all) => {
          const relevant = all.filter(
            (claim) =>
              (!pickup || claim.decision === "Approved") &&
              (!itemId || String(claim.item_id) === itemId),
          );
          const actionable = (claim) =>
            pickup ? !claim.collected_at : claim.decision === "Pending";
          const open = relevant.filter(actionable).length;
          const done = relevant.length - open;
          const shown =
            view === "open"
              ? relevant.filter(actionable)
              : view === "history"
                ? relevant.filter((c) => !actionable(c))
                : relevant;
          const groups = new Map();
          for (const claim of shown) {
            if (!groups.has(claim.item_id)) groups.set(claim.item_id, []);
            groups.get(claim.item_id).push(claim);
          }
          return (
            <>
              <div className="queue-header">
                <div
                  className="tabs"
                  aria-label={pickup ? t("Pickup views") : t("Claim views")}
                >
                  {[
                    [
                      "open",
                      pickup ? t("Awaiting collection") : t("Needs review"),
                      open,
                    ],
                    ["history", pickup ? t("Collected") : t("Decided"), done],
                    ["all", "All", relevant.length],
                  ].map(([id, label, n]) => (
                    <button
                      key={id}
                      aria-pressed={view === id}
                      className={view === id ? "active" : ""}
                      onClick={() => setView(id)}
                    >
                      {t(label)}
                      <span>{n}</span>
                    </button>
                  ))}
                </div>
                {itemId && (
                  <a className="text" href={pickup ? "#/pickup" : "#/staff"}>
                    {zh
                      ? "清除 " + ref(itemId) + " 筛选"
                      : t("Clear ") + ref(itemId) + " filter"}
                  </a>
                )}
              </div>
              {groups.size === 0 ? (
                <Empty
                  icon={pickup ? "pickup" : "review"}
                  title={
                    view === "open"
                      ? pickup
                        ? t("No pickups waiting")
                        : t("No claims need review")
                      : t("No records in this view")
                  }
                  action={
                    view === "open" &&
                    (pickup ? (
                      <a href="#/staff" className="button">
                        {t("Go to claim review")}{" "}
                        <Icon name="arrow" size={16} />
                      </a>
                    ) : (
                      <a href="#/pickup" className="button">
                        {t("Go to pickup desk")} <Icon name="arrow" size={16} />
                      </a>
                    ))
                  }
                >
                  {view === "open"
                    ? pickup
                      ? t(
                          "Approved claims appear here when an item is ready to collect.",
                        )
                      : t(
                          "New ownership claims appear here when students submit them.",
                        )
                    : t("Try another view to see available records.")}
                </Empty>
              ) : (
                <div className="list staff-list">
                  {[...groups.entries()].map(([id, claims]) => {
                    const item = claims[0];
                    return (
                      <article className="paper staff-group" key={id}>
                        <header className="staff-item-header">
                          <Photo item={item} />
                          <div>
                            <p className="record-meta">
                              <span className="id-label">{ref(id)}</span>{" "}
                              {t(item.desk_name)} · {t(item.building)} ·{" "}
                              {t(item.room)}
                              {item.location_note && " · " + item.location_note}
                            </p>
                            <h2>
                              <a href={"#/item/" + id}>{item.title}</a>
                            </h2>
                          </div>
                          <Status value={item.status} />
                        </header>
                        {claims.length > 1 && !pickup && (
                          <p className="comparison-note">
                            <Icon name="review" size={17} />
                            {t("Compare all claims before deciding")} · {claims.length} {t("claimants")}
                          </p>
                        )}
                        <div className={claims.length > 1 && !pickup ? "claim-comparison" : ""}>
                        {claims.map((claim) => (
                          <section className="staff-row" key={claim.id}>
                            <div className="claimant">
                              <span className="avatar" aria-hidden="true">
                                {claim.claimant.slice(0, 1)}
                              </span>
                              <div>
                                <h3>{claim.claimant}</h3>
                                <p>{claim.email}</p>
                              </div>
                              {!pickup && <Status value={claim.decision} />}
                            </div>
                            <div className="staff-evidence">
                              {pickup && claim.collected_at ? (
                                <>
                                  <strong>{t("Pickup receipt")}</strong>
                                  <p>
                                    {t("Handed over by")} {claim.staff} ·{" "}
                                    {time(claim.collected_at, language)}{" "}
                                    {t("China Standard Time")}
                                  </p>
                                </>
                              ) : (
                                <>
                                  <strong>
                                    {pickup
                                      ? t("Verified evidence")
                                      : t("Private evidence")}
                                  </strong>
                                  <p className="proof">{claim.evidence}</p>
                                  {!pickup && claim.proof_request && (
                                    <div className="proof-exchange">
                                      <strong>{t(claim.verification_state)}</strong>
                                      <p>{claim.proof_request}</p>
                                      {claim.proof_response && (
                                        <p><b>{t("Student response")}:</b> {claim.proof_response}</p>
                                      )}
                                    </div>
                                  )}
                                </>
                              )}
                              {!pickup && <CategoryGuide category={claim.category} compact />}
                              {!pickup && <ClaimTimeline claim={claim} />}
                            </div>
                            {actionable(claim) && (
                              <div className="buttons staff-buttons">
                                {pickup && claim.status === "Awaiting intake" ? (
                                  <a className="button" href={"#/operations?item="+claim.item_id}>{t("Confirm physical intake")}</a>
                                ) : pickup && (claim.pass_expired || !claim.expires_at) ? (
                                  <button className="primary" onClick={() => setSelected({ claim, mode: "renew" })}>{t("Renew pickup pass")}</button>
                                ) : (
                                <button
                                  className="primary"
                                  onClick={() =>
                                    setSelected({
                                      claim,
                                      mode: pickup ? "pickup" : "approve",
                                    })
                                  }
                                >
                                  {pickup
                                    ? t("Record pickup")
                                    : t("Approve claim")}
                                </button>
                                )}
                                {!pickup && (
                                  <>
                                    <button onClick={() => setSelected({ claim, mode: "request" })}>
                                      {t("Ask for proof")}
                                    </button>
                                    <button onClick={() => setSelected({ claim, mode: "inperson" })}>
                                      {t("In-person check")}
                                    </button>
                                    <button onClick={() => setSelected({ claim, mode: "reject" })}>
                                      {t("Reject")}
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                            {pickup && claim.collected_at && (
                              <div className="buttons staff-buttons">
                                <button onClick={() => setSelected({ claim, mode: "check" })}>
                                  {t("Check code")}
                                </button>
                              </div>
                            )}
                          </section>
                        ))}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          );
        }}
      </Load>
      {selected && (
        <ConfirmDialog
          title={ACTIONS[selected.mode].title}
          label={ACTIONS[selected.mode].label}
          danger={ACTIONS[selected.mode].danger}
          busy={action.busy}
          disabled={
            (["request", "inperson"].includes(selected.mode) &&
              verificationNote.trim().length < 3) ||
            (["pickup", "check"].includes(selected.mode) &&
              pickupCode.trim().length < 6) ||
            (needsInPersonCheck && !checkedInPerson)
          }
          onClose={closeDialog}
          onConfirm={perform}
        >
          <p>
            <strong>{selected.claim.title}</strong> ·{" "}
            {ref(selected.claim.item_id)}
            <br />
            {selected.claim.claimant}
          </p>
          {(selected.mode === "request" || selected.mode === "inperson") && (
            <label>
              {selected.mode === "inperson"
                ? t("What should the student bring or show?")
                : t("What additional detail should the student provide?")}
              <textarea
                rows="3"
                minLength="3"
                maxLength="280"
                required
                value={verificationNote}
                onChange={(event) => setVerificationNote(event.target.value)}
              />
            </label>
          )}
          {["pickup", "check"].includes(selected.mode) && (
            <label>
              {t("Scan or enter pickup code")}
              <input
                autoFocus
                autoComplete="off"
                minLength="6"
                required
                value={pickupCode}
                onChange={(event) => setPickupCode(event.target.value)}
              />
            </label>
          )}
          {needsInPersonCheck && (
            <label className="check-row">
              <input
                type="checkbox"
                checked={checkedInPerson}
                onChange={(event) => setCheckedInPerson(event.target.checked)}
              />
              {t("I completed the in-person check with this student.")}
            </label>
          )}
          {["approve", "request", "inperson"].includes(selected.mode) && (
            <CategoryGuide category={selected.claim.category} compact />
          )}
          <p>
            {selected.mode === "approve"
              ? t(
                  "Approval rejects competing claims. Pickup becomes available after physical intake.",
                )
              : selected.mode === "check"
                ? t("This item was already returned. The server should refuse the code, and the receipt stays unchanged.")
              : selected.mode === "pickup"
                ? t(
                    "The pass works once and is rejected after use or expiry. Verify the student ID before handover.",
                  )
                : selected.mode === "renew"
                  ? t("A new single-use code will replace the expired pass. The claimant can view it in My activity.")
                : selected.mode === "request"
                  ? t("The student will receive this private question and can reply from My activity.")
                  : selected.mode === "inperson"
                    ? t("The student will be asked to complete verification at the collection desk.")
                : t(
                    "The student will see that this claim was rejected in My activity.",
                  )}
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
