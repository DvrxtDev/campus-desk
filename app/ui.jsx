import Image from "next/image";
import { useLocale } from "./locale.jsx";
import React, { useEffect, useId, useRef, useState } from "react";

const ICONS = {
  camera: "M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  tag: "M3 3h9l10 10-9 9L3 12ZM7 7h.01",
  sort: "M4 7l4-4 4 4M8 3v17M12 17l4 4 4-4M16 4v17",
  help: "M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 4 2.85Q12 12 12 14M12 17h.01",
  archive: "M4 7h16l-1 13H5L4 7ZM3 4h18v3H3zM9 12h6",
  search: "M15.5 15.5 21 21M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z",
  activity: "M3 12h4l3-7 4 14 3-7h4",
  review:
    "M9 5H6a2 2 0 0 0-2 2v13h16V7a2 2 0 0 0-2-2h-3M9 3h6v5H9zM8 13h8M8 16h5",
  pickup: "M3 9h18M5 9v11h14V9M3 9l3-5h12l3 5M9 14h6",
  plus: "M12 5v14M5 12h14",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  back: "M20 12H5m6-6-6 6 6 6",
  pin: "M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  date: "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18",
  grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  lock: "M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Zm2 0V7a4 4 0 0 1 8 0v3m-4 4v3",
  logout: "M10 4H5v16h5m4-13 5 5-5 5m-6-5h11",
  check: "m5 12 4 4L19 6",
  x: "m6 6 12 12M6 18 18 6",
  down: "m6 9 6 6 6-6",
  alert: "M12 8v5m0 3h.01M12 3 2 21h20L12 3Z",
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM9 21h6",
};

export function Icon({ name, size = 20, className = "" }) {
  return (
    <svg
      className={"icon " + className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

export function Brand({ link = true }) {
  const name = (
    <>
      <svg width="36" height="36" viewBox="0 0 40 40" aria-hidden="true">
        <path
          fill="var(--orange)"
          fillRule="evenodd"
          d="M3 19 19 3Q20 2 23 2L35 3Q38 3 38 6L38 18Q38 20 36 22L21 37Q18 40 15 37L3 25Q0 22 3 19ZM32 11a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z"
        />
        <path
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          d="m11 21 7 7m-3-11 7 7"
        />
      </svg>
      <span>Campus Lost &amp; Found System</span>
      <small>NUIST</small>
    </>
  );
  return link ? (
    <a className="brand" href="#/browse">
      {name}
    </a>
  ) : (
    <div className="brand">{name}</div>
  );
}

const LABELS = {
  Open: "Available",
  Pending: "Pending",
  "Ready for pickup": "Ready for pickup",
};
export function Status({ value }) {
  const { t } = useLocale();

  return (
    <span
      className={"status status-" + value.toLowerCase().replaceAll(" ", "-")}
    >
      <i aria-hidden="true" />
      {t(LABELS[value] || value)}
    </span>
  );
}

const ASSETS = [
  "case.webp",
  "bottle.webp",
  "keys.webp",
  "umbrella.webp",
  "wallet.webp",
  "glasses.webp",
  "notebook.webp",
];
export function Photo(props) {
  return <ItemPhoto key={props.item.image_key} {...props} />;
}

function ItemPhoto({ item, className = "", eager = false }) {
  const { t } = useLocale();

  const [upload, setUpload] = React.useState(null);
  const [failed, setFailed] = React.useState(false);
  const key = item.image_key;
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const token = JSON.parse(
      sessionStorage.getItem("campus-session") || "null",
    )?.token;
    let src;
    fetch("/api/images/" + key, {
      headers: token ? { Authorization: "Bearer " + token } : {},
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.blob();
      })
      .then((blob) => {
        if (controller.signal.aborted) return;
        src = URL.createObjectURL(blob);
        setUpload(src);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => {
      controller.abort();
      if (src) URL.revokeObjectURL(src);
    };
  }, [key]);
  const preset = ASSETS[item.photo];
  const url = key
    ? upload
    : preset && "/inventory/" + preset;
  return (
    <div
      className={
        "photo " +
        className +
        (!url ? " no-photo" : "") +
        (item.photo === 0 ? " case-photo" : "")
      }
    >
      {url ? (
        <Image
          unoptimized
          fill
          src={url}
          alt=""
          loading={eager ? "eager" : "lazy"}
          decoding="async"
        />
      ) : (
        <>
          <Icon name="camera" size={26} />
          <span>
            {failed
              ? t("Photo unavailable")
              : key
                ? t("Loading photo…")
                : t("No photo")}
          </span>
        </>
      )}
    </div>
  );
}

export function Empty({ icon = "archive", title, children, action }) {
  const { t } = useLocale();

  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon name={icon} size={24} />
      </div>
      <h2>{t(title)}</h2>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function useReveal(message) {
  const ref = useRef(null);
  useEffect(() => {
    if (message) ref.current?.scrollIntoView({ block: "nearest" });
  }, [message]);
  return ref;
}

export function ErrorText({ children }) {
  const { t } = useLocale();
  const place = useReveal(children);

  return children ? (
    <p className="error" role="alert" ref={place}>
      <Icon name="alert" size={17} />
      <span>{t(children)}</span>
    </p>
  ) : null;
}

export function Load({ state, children, label = "Loading", variant = "row" }) {
  const { t } = useLocale();

  if (state.loading)
    return (
      <div role="status" className={"loading loading-" + variant}>
        <span className="sr-only">{t(label)}…</span>
        {Array.from({ length: variant === "cards" ? 3 : 1 }, (_, i) => (
          <div className="skeleton" aria-hidden="true" key={i} />
        ))}
      </div>
    );
  if (state.error)
    return (
      <div className="load-error">
        <ErrorText>{state.error}</ErrorText>
        <button onClick={state.reload}>{t("Retry")}</button>
      </div>
    );
  return children(state.data);
}

export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(callback) {
    setError("");
    setBusy(true);
    try {
      await callback();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}

export function PageTitle({ tag, title, children, action }) {
  const { t } = useLocale();

  return (
    <header className="page-title">
      <div>
        {tag && <p className="eyebrow">{t(tag)}</p>}
        <h1>{t(title)}</h1>
        {children && <p className="page-intro">{children}</p>}
      </div>
      {action}
    </header>
  );
}

export function ConfirmDialog({
  title,
  children,
  label,
  onClose,
  onConfirm,
  danger = false,
  busy = false,
  disabled = false,
}) {
  const { t } = useLocale();

  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="confirm-dialog"
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <div className={"dialog-icon" + (danger ? " dialog-danger" : "")}>
        <Icon name={danger ? "alert" : "check"} />
      </div>
      <h2 id={id}>{t(title)}</h2>
      <div className="dialog-copy">{children}</div>
      <div className="buttons">
        <button onClick={onClose} disabled={busy} autoFocus>
          {t("Cancel")}
        </button>
        <button
          className={danger ? "destructive" : "primary"}
          disabled={busy || disabled}
          onClick={onConfirm}
        >
          {t(label)}
        </button>
      </div>
    </dialog>
  );
}
