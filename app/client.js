import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";

const unreachable = "Could not reach the server. Check that the app is running.";

export async function request(path, token, method = "GET", body, signal) {
  const response = await fetch("/api/" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
    signal,
  }).catch((error) => {
    throw error.name === "AbortError" ? error : new Error(unreachable);
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const error = new Error(data?.error || "The request failed. Try again.");
    error.status = response.status;
    error.data = data;
    if (error.status === 401 && token)
      window.dispatchEvent(new Event("session-ended"));
    throw error;
  }
  if (method !== "GET" && /^(lost-reports|notifications)\b/.test(path))
    window.dispatchEvent(new Event("matches-changed"));
  return data;
}

// Restore only on the client. After a local change, React state takes
// precedence even if storage is blocked or another tab writes to it.
const noSubscription = () => () => {};
export function useStoredState(storage, key) {
  const [value, setValue] = useState();
  const restored = useSyncExternalStore(
    noSubscription,
    () => {
      if (value !== undefined) return null;
      try {
        return window[storage].getItem(key);
      } catch {
        return null;
      }
    },
    () => null,
  );
  return [value === undefined ? restored : value, setValue];
}

export function useData(path, token) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  // Tie each response to one request, including retries and repeat visits.
  const query = useMemo(() => ({ path, token, attempt }), [path, token, attempt]);
  useEffect(() => {
    const controller = new AbortController();
    request(query.path, query.token, "GET", undefined, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ query, state: { data } });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setResult({
            query,
            state: { status: error.status, error: error.message },
          });
      });
    return () => controller.abort();
  }, [query]);
  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  return result?.query === query
    ? { ...result.state, reload }
    : { loading: true, reload };
}

export const today = () =>
  new Date(Date.now() + 28800000).toISOString().slice(0, 10);
export const ref = (id) => "F-" + String(id).padStart(3, "0");
export const day = (date, language = "en") =>
  new Intl.DateTimeFormat(language, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "Asia/Shanghai",
  }).format(new Date(date));
export const time = (date, language = "en") =>
  new Intl.DateTimeFormat(language, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Shanghai",
  }).format(new Date(date));
