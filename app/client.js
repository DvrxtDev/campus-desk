import { useCallback, useEffect, useState } from "react";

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

export function useData(path, token) {
  const [state, setState] = useState({ loading: true });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState({ loading: true });
    request(path, token, "GET", undefined, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ data });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setState({
            status: error.status,
            error: error.message,
          });
      });
    return () => controller.abort();
  }, [path, token, attempt]);
  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  return { ...state, reload };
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
