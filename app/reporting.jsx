import React, { useState, useRef } from "react";
import { PlaceField, ViewPlace } from "./places.jsx";
import { useLocale } from "./locale.jsx";
import { day, today } from "./client.js";

export function ReportTime({ record, lost }) {
  const { t } = useLocale();
  const [range, setRange] = useState(Boolean(record.noticed_at));
  if (!lost)
    return (
      <label>
        {t("Time found (optional, China time)")}
        <input
          type="time"
          name="event_time"
          defaultValue={record.event_time || ""}
        />
      </label>
    );
  return (
    <div className="time-window">
      <button
        type="button"
        className="text"
        aria-expanded={range}
        onClick={() => setRange(!range)}
      >
        {range ? t("Remove time range") : t("+ Add a time range")}
      </button>
      {range && (
        <>
          <p className="location-hint">
            {t("Use the date above for the start. All times are China time.")}
          </p>
          <div className="form-columns">
            <label>
              {t("Last seen at")}
              <input
                type="time"
                name="event_time"
                required
                defaultValue={record.event_time || ""}
              />
            </label>
            <label>
              {t("Noticed missing on")}
              <input
                type="datetime-local"
                name="noticed_at"
                max={today() + "T23:59"}
                required
                defaultValue={record.noticed_at || ""}
              />
            </label>
          </div>
        </>
      )}
    </div>
  );
}

export function OtherLocations({ record, places }) {
  const { t } = useLocale();
  const [rows, setRows] = useState(() =>
    (record.alternatives || []).map((place, key) => ({ place, key })),
  );
  const next = useRef(rows.length);
  return (
    <div className="other-places">
      {rows.map(({ key, place }, i) => (
        <div className="other-place" key={key}>
          <button
            type="button"
            className="text remove-place"
            aria-label={t("Remove location") + " " + (i + 2)}
            onClick={() => setRows(rows.filter((r) => r.key !== key))}
          >
            {t("Remove")}
          </button>
          <PlaceField
            places={places}
            record={place}
            label={t("Possible location") + " " + (i + 2)}
            prefix={"alt" + i + "_"}
          />
        </div>
      ))}
      {rows.length < 2 && (
        <button
          type="button"
          className="text"
          onClick={() => setRows([...rows, { key: next.current++, place: {} }])}
        >
          {t("+ Add another possible location")}
        </button>
      )}
      <small>{t("Up to 3 locations. Only you can see them.")}</small>
    </div>
  );
}

export function readReport(body, lost) {
  body.event_time = body.event_time || null;
  if (!lost) return;
  body.noticed_at = body.noticed_at || null;
  body.alternatives = [];
  for (let i = 0; i < 2; i++) {
    const prefix = "alt" + i + "_";
    if (!(prefix + "location_id" in body)) continue;
    const place = {};
    for (const field of ["location_id", "pin_x", "pin_y"]) {
      const value = body[prefix + field];
      place[field] = value ? Number(value) : null;
      delete body[prefix + field];
    }
    body.alternatives.push(place);
  }
}

export function ReportSummary({ record, places }) {
  const { t, language } = useLocale();
  return (
    <>
      {record.event_time && (
        <p className="location-hint">
          {day(record.date, language)} · {record.event_time}
          {record.noticed_at &&
            " – " +
              (record.noticed_at.startsWith(record.date)
                ? ""
                : day(record.noticed_at.slice(0, 10), language) + " · ") +
              record.noticed_at.slice(11)}{" "}
          {t("China Standard Time")}
        </p>
      )}
      {record.alternatives?.map((alt) => {
        const p = places.find((p) => p.id === alt.location_id);
        return (
          p && (
            <div key={p.id} className="possible-place">
              {t("Possible location")} · {t(p.building)} · {t(p.room)}{" "}
              <ViewPlace places={places} record={alt} />
            </div>
          )
        );
      })}
    </>
  );
}
