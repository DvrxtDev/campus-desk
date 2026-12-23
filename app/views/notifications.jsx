import React from "react";
import { useLocale } from "../locale.jsx";
import { day, request, useData } from "../client.js";
import { Empty, Icon, Load, PageTitle } from "../ui.jsx";

export function Notifications({ token, navigate }) {
  const { t, language } = useLocale();
  const state = useData("notifications", token);
  return (
    <section className="notifications narrow">
      <PageTitle
        tag={t("MATCH NOTIFICATIONS")}
        title={t("Potential matches")}
        action={
          state.data?.unread ? (
            <button
              onClick={async () => {
                await request("notifications", token, "PATCH", {});
                state.reload();
              }}
            >
              {t("Mark all as read")}
            </button>
          ) : null
        }
      >
        {t(
          "New found items that match the category, location, date or name in your private lost reports.",
        )}
      </PageTitle>
      <Load state={state} label={t("Loading match notifications")}>
        {(data) =>
          data.items.length ? (
            <div className="notification-list">
              {data.items.map((entry) => (
                <article
                  className={
                    "paper notification" + (entry.read_at ? "" : " unread")
                  }
                  key={entry.id}
                >
                  <div className="notification-icon" aria-hidden="true">
                    <Icon name="bell" />
                  </div>
                  <div>
                    <small>
                      {entry.read_at ? t("Seen") : t("New match")} ·{" "}
                      {day(entry.created_at, language)}
                    </small>
                    <h2>{entry.item_title}</h2>
                    <p>
                      {t(entry.category)} · {t(entry.building)} ·{" "}
                      {t(entry.room)}
                    </p>
                    <p className="notification-source">
                      {t("Matched with your report")} · {entry.report_title}
                    </p>
                  </div>
                  <button
                    className="button primary"
                    onClick={async () => {
                      await request(
                        "notifications/" + entry.id,
                        token,
                        "PATCH",
                        {},
                      );
                      navigate("item/" + entry.item_id + "?from=notifications");
                    }}
                  >
                    {t("Review match")}
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <Empty icon="bell" title={t("No match notifications yet")}>
              {t(
                "We will add a notification when a found item matches one of your open lost reports.",
              )}
            </Empty>
          )
        }
      </Load>
    </section>
  );
}
