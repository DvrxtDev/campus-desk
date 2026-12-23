import { useLocale } from "../locale.jsx";
import { ViewPlace } from "../places.jsx";
import React, { useState } from "react";
import { request, useData, ref, day } from "../client.js";
import { Icon, Status, Photo, Load, ErrorText, useAction } from "../ui.jsx";
import { CategoryGuide } from "../verification.jsx";

export function Item({ places, token, id, admin, params, navigate }) {
  const { t, language } = useLocale();

  const itemState = useData("found-items/" + id, token);
  const query = params.toString();
  const fromMatches = params.get("from") === "matches";
  return (
    <>
      <a
        href={
          fromMatches
            ? "#/matches?report=" +
              encodeURIComponent(params.get("report") || "")
            : "#/browse" + (query ? "?" + query : "")
        }
        className="text back"
      >
        <Icon name="back" size={17} />{" "}
        {fromMatches ? t("Back to possible matches") : t("Back to results")}
      </a>
      <Load state={itemState} label={t("Loading item")}>
        {(item) => (
          <>
            <header className="page-title item-title">
              <div>
                <div className="item-kicker">
                  <span className="id-label">{ref(item.id)}</span>
                  <span>{t(item.category)}</span>
                </div>
                <h1>{item.title}</h1>
              </div>
              <Status value={item.status} />
            </header>
            <div className="item-detail-layout">
              <article className="item-dossier">
                <Photo item={item} className="detail-photo" eager />
                <div className="paper dossier-body">
                  <dl className="item-facts">
                    <div>
                      <Icon name="pin" size={18} />
                      <dt>{t("Found at")}</dt>
                      <dd>
                        {t(item.building)} · {t(item.room)}
                        {item.location_note && " · " + item.location_note}
                        <ViewPlace record={item} places={places} />
                      </dd>
                    </div>
                    <div>
                      <Icon name="date" size={18} />
                      <dt>{t("Found on")}</dt>
                      <dd>
                        {day(item.date, language)}
                        {item.event_time &&
                          " · " +
                            item.event_time +
                            " " +
                            t("China Standard Time")}
                      </dd>
                    </div>
                  </dl>
                  <h2>{t("Description")}</h2>
                  <p className="description">{item.details}</p>
                  <p className="record-note">{t("Collection desk")}: {t(item.desk_name)} · {t(item.intake_at ? "Intake confirmed" : "Not yet received")}</p>
                  {admin && item.can_manage && <a className="button" href={"#/operations?item="+item.id}>{t("Physical inventory")}</a>}
                  {(admin ? item.can_manage : item.mine) &&
                    !item.locked &&
                    item.status === "Open" && (
                      <a
                        className="button"
                        href={"#/report?kind=found&id=" + id}
                      >
                        {t("Manage listing")} <Icon name="arrow" size={16} />
                      </a>
                    )}
                </div>
              </article>
              <aside className="paper claim-panel">
                <div className="empty-icon">
                  <Icon name={item.status === "Open" ? "lock" : "pickup"} />
                </div>
                {item.status !== "Open" ? (
                  <>
                    <h2>{t(item.status)}</h2>
                    <p>
                      {item.status === "Returned"
                        ? t("The campus desk has recorded collection.")
                        : item.status === "Awaiting intake" ? t("The desk has not received this item yet.") : item.status === "Archived" ? t("This listing is no longer available.") : t(
                            "The approved claimant can collect this item at the campus property desk.",
                          )}
                    </p>
                    {!admin && (
                      <a href="#/activity" className="button">
                        {t("View my activity")} <Icon name="arrow" size={16} />
                      </a>
                    )}
                  </>
                ) : !token ? (
                  <>
                    <h2>{t("Is this yours?")}</h2>
                    <p>
                      {t(
                        "Sign in to share a private detail that desk staff can check against this item.",
                      )}
                    </p>
                    <a
                      className="button primary"
                      href={
                        "#/login?next=" +
                        encodeURIComponent(
                          "item/" + id + (query ? "?" + query : ""),
                        )
                      }
                    >
                      {t("Sign in to claim")}
                    </a>
                  </>
                ) : admin && !item.can_manage ? (
                  <>
                    <h2>{t("Another collection desk")}</h2>
                    <p>
                      {t(
                        "Only staff assigned to this desk can manage the listing and review claims.",
                      )}
                    </p>
                  </>
                ) : admin || item.mine ? (
                  <>
                    <h2>
                      {admin
                        ? t("Review ownership claims")
                        : t("Your found listing")}
                    </h2>
                    <p>
                      {admin
                        ? t(
                            "Check any ownership evidence against the physical item before approving a claim.",
                          )
                        : t(
                            "The desk will review ownership claims for this item.",
                          )}
                    </p>
                    {admin && (
                      <a href={"#/staff?item=" + id} className="button">
                        {t("View claims")} <Icon name="arrow" size={16} />
                      </a>
                    )}
                  </>
                ) : (
                  <ClaimForm token={token} item={item} navigate={navigate} />
                )}
              </aside>
            </div>
          </>
        )}
      </Load>
    </>
  );
}

function ClaimForm({ token, item, navigate }) {
  const { t } = useLocale();

  const claims = useData("claims", token);
  const action = useAction();
  const [evidence, setEvidence] = useState("");
  return (
    <Load state={claims} label={t("Checking your claims")}>
      {(records) => {
        const pending = records.find(
          (claim) => claim.item_id === item.id && claim.decision === "Pending",
        );
        if (pending)
          return (
            <>
              <h2>{t("Claim pending")}</h2>
              <p>
                {t(
                  "Desk staff are checking the ownership evidence you submitted.",
                )}
              </p>
              <a className="button" href="#/activity">
                {t("View my claim")} <Icon name="arrow" size={16} />
              </a>
            </>
          );
        return (
          <>
            <h2>{t("Claim this item")}</h2>
            <p>
              {t(
                "Describe a detail the desk can check, such as initials, a mark or something inside the item.",
              )}
            </p>
            <CategoryGuide category={item.category} compact />
            <form
              className="claim-form"
              onSubmit={(event) => {
                event.preventDefault();
                action.run(async () => {
                  await request("claims", token, "POST", {
                    item_id: item.id,
                    evidence: evidence.trim(),
                  });
                  navigate("activity?sent=1");
                });
              }}
            >
              <label htmlFor="proof">{t("Private ownership evidence")}</label>
              <textarea
                id="proof"
                name="evidence"
                aria-describedby="proof-access"
                minLength={3}
                maxLength={600}
                rows={5}
                required
                value={evidence}
                onChange={(event) => setEvidence(event.target.value)}
              />
              <div className="evidence-help">
                <p id="proof-access">
                  <Icon name="lock" size={14} />{" "}
                  {t("Visible to you and desk staff")}
                </p>
                <span>{evidence.length}/600</span>
              </div>
              <ErrorText>{action.error}</ErrorText>
              <button className="primary" disabled={action.busy}>
                {action.busy ? t("Sending…") : t("Submit claim")}{" "}
                <Icon name="arrow" size={16} />
              </button>
            </form>
          </>
        );
      }}
    </Load>
  );
}
