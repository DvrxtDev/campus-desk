import React, { createContext, useContext, useEffect, useState } from "react";
import { chinese } from "./translate.js";

const Locale = createContext({ language: "en" });
const storageKey = "nuist-locale";
const original = (value) => value;

export function LocaleProvider({ children }) {
  const [language, setLanguage] = useState("en");
  useEffect(() => {
    try {
      if (localStorage.getItem(storageKey) === "zh-CN") setLanguage("zh-CN");
    } catch {
      /* Storage is optional in private browsers. */
    }
  }, []);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  function toggleLanguage() {
    const next = language === "en" ? "zh-CN" : "en";
    setLanguage(next);
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      /* Use this session only. */
    }
  }
  return (
    <Locale.Provider value={{ language, toggleLanguage }}>
      {children}
    </Locale.Provider>
  );
}
export function useLocale() {
  const { language = "en", toggleLanguage } = useContext(Locale);
  const zh = language === "zh-CN";
  return { zh, t: zh ? chinese : original, language, toggleLanguage };
}
