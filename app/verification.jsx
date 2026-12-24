"use client";

import React from "react";
import { QRCodeSVG } from "qrcode.react";
import { time } from "./client.js";
import { useLocale } from "./locale.jsx";
import { auditDetail } from "./translate.js";
import { Icon } from "./ui.jsx";

const guidance = {
  Electronics:
    "Describe the lock screen, a serial-number ending or a paired accessory.",
  Drinkware:
    "Describe the lid, a hidden scratch, sticker residue or what was inside.",
  Keys: "Describe the number and shape of keys, plus any keyring or tag.",
  Accessories:
    "Describe an engraving, hidden mark, unusual wear or something inside.",
  Stationery:
    "Describe the first page, handwriting, cover damage or a hidden note.",
  Other: "Describe a detail that is not visible in the public listing.",
};

export function CategoryGuide({ category, compact = false }) {
  const { t } = useLocale();
  const copy = guidance[category] || guidance.Other;
  return (
    <aside className={compact ? "verification-guide compact" : "verification-guide"}>
      <Icon name="lock" size={17} />
      <div>
        <strong>{t("Useful proof for")} {t(category || "Other")}</strong>
        <p>{t(copy)}</p>
      </div>
    </aside>
  );
}

export function ClaimTimeline({ claim }) {
  const { t, language } = useLocale();
  if (!claim.timeline?.length) return null;
  return (
    <section className="verification-timeline">
      <h3>{t("Claim timeline")}</h3>
      <ol>
        {claim.timeline.map((entry, index) => (
          <li key={entry.created_at + entry.event + index}>
            <span aria-hidden="true" />
            <div>
              <strong>{t(entry.event)}</strong>
              <time dateTime={entry.created_at}>
                {time(entry.created_at, language)}
              </time>
              {entry.detail && <p>{entry.event === "Claim rejected" ? auditDetail(entry.detail, t) : entry.detail}</p>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function PickupPass({ claim }) {
  const { t, language } = useLocale();
  if (!claim.pickup_code) return null;
  const expired = Boolean(claim.pass_expired);
  const used = Boolean(claim.used_at || claim.collected_at);
  const value = `NUIST-LF:${claim.id}:${claim.pickup_code}`;
  return (
    <section className={`pickup-pass ${used || expired ? "inactive" : ""}`}>
      <div className="pickup-pass-copy">
        <p className="eyebrow">{t("SINGLE-USE PICKUP PASS")}</p>
        <h3>{used ? t("Pass used") : expired ? t("Pass expired") : t("Ready to collect")}</h3>
        <p>
          {used
            ? t("The desk has already confirmed this handover.")
            : expired
              ? t("Ask the property desk to review the expired pass.")
              : t("Show this code with your student ID at the collection desk.")}
        </p>
        <code>{claim.pickup_code}</code>
        <small>
          {t("Valid until")} {time(claim.expires_at, language)} · {t("China Standard Time")}
        </small>
      </div>
      {!used && !expired && (
        <div className="pickup-qr" aria-label={t("Pickup QR code")}>
          <QRCodeSVG value={value} size={132} level="M" marginSize={1} />
        </div>
      )}
    </section>
  );
}
