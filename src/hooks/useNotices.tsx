import { useContext, useEffect, useState } from "react";
import AppContext from "../context/AppContext";
import { Language } from "../data";

// Data specification (v4.0):
// http://static.data.gov.hk/td/special-traffic-news/tc/Data_Specification_for_STN_Traditional_Chinese_v4.0.pdf
const FEED_URL = "https://www.td.gov.hk/tc/special_news/trafficnews.xml";
const STORAGE_KEY = "trafficNews";
const LEGACY_STORAGE_KEY = "notices";
const REFRESH_INTERVAL = 60 * 1000;
const RETENTION = 24 * 60 * 60 * 1000;

type LocalizedText = Record<Language, string>;

export interface Notice {
  id: string;
  incidentNo: string;
  heading: LocalizedText;
  detail: LocalizedText;
  location: LocalizedText;
  district: LocalizedText;
  direction: LocalizedText;
  nearLandmark: LocalizedText;
  betweenLandmark: LocalizedText;
  status: "NEW" | "UPDATED" | "CLOSED";
  statusLabel: LocalizedText;
  content: LocalizedText;
  // ISO 8601 with Hong Kong offset
  date: string;
  latitude?: number;
  longitude?: number;
}

export type NoticesStatus = "loading" | "ready" | "error";

const useNotices = () => {
  const { isVisible } = useContext(AppContext);
  const [notices, setNotices] = useState<Notice[]>(loadNotices);
  const [status, setStatus] = useState<NoticesStatus>("loading");

  useEffect(() => {
    if (!isVisible || navigator.userAgent === "prerendering") {
      return;
    }
    const controller = new AbortController();

    const fetchData = () =>
      fetch(FEED_URL, { signal: controller.signal })
        .then((r) => {
          if (!r.ok) throw new Error(`Traffic news responded ${r.status}`);
          return r.text();
        })
        .then((xml) => {
          const latest = parseNotices(xml);
          if (controller.signal.aborted) return;
          setNotices((prev) => mergeNotices(prev, latest));
          setStatus("ready");
        })
        .catch((e) => {
          if (controller.signal.aborted) return;
          console.error(e);
          setStatus("error");
        });

    fetchData();
    const interval = setInterval(fetchData, REFRESH_INTERVAL);

    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [isVisible]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(notices));
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch (e) {
      console.error(e);
    }
  }, [notices]);

  return { notices, status };
};

export default useNotices;

const getTime = ({ date }: Notice) => Date.parse(date) || 0;

const getKey = ({ incidentNo, id }: Notice) => incidentNo || id;

const isRecent = (notice: Notice) => Date.now() - getTime(notice) <= RETENTION;

const compareNotices = (current: Notice, next: Notice) =>
  getTime(next) - getTime(current) || Number(next.id) - Number(current.id) || 0;

const loadNotices = (): Notice[] => {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(stored) ? stored.filter(isRecent) : [];
  } catch {
    return [];
  }
};

// Keep only the latest message of each incident. Messages which are no longer
// in the feed are dropped once they are older than the retention period.
const mergeNotices = (stored: Notice[], latest: Notice[]): Notice[] => {
  const inFeed = new Set(latest.map(getKey));
  const merged = new Map<string, Notice>();
  [...stored, ...latest].forEach((notice) => {
    const key = getKey(notice);
    const current = merged.get(key);
    if (!current || compareNotices(current, notice) >= 0) {
      merged.set(key, notice);
    }
  });
  return Array.from(merged.values())
    .filter((notice) => inFeed.has(getKey(notice)) || isRecent(notice))
    .sort((a, b) => getTime(b) - getTime(a));
};

const parseNotices = (xml: string): Notice[] => {
  const root = new window.DOMParser().parseFromString(xml, "text/xml");
  if (
    root.querySelector("parsererror") ||
    root.documentElement.tagName !== "list"
  ) {
    throw new Error("Malformed traffic news");
  }
  return Array.from(root.querySelectorAll("message")).map(parseMessage);
};

const parseMessage = (message: Element): Notice => {
  const text = (tag: string) =>
    message.querySelector(tag)?.textContent?.trim() ?? "";
  const localized = (tag: string): LocalizedText => ({
    en: text(`${tag}_EN`),
    zh: text(`${tag}_CN`),
  });
  const coordinate = (tag: string, limit: number) => {
    const value = parseFloat(text(tag));
    return Math.abs(value) <= limit ? value : undefined;
  };
  const status = text("INCIDENT_STATUS_EN").toUpperCase();

  return {
    id: text("ID"),
    incidentNo: text("INCIDENT_NUMBER"),
    heading: localized("INCIDENT_HEADING"),
    detail: localized("INCIDENT_DETAIL"),
    location: localized("LOCATION"),
    district: localized("DISTRICT"),
    direction: localized("DIRECTION"),
    nearLandmark: localized("NEAR_LANDMARK"),
    betweenLandmark: localized("BETWEEN_LANDMARK"),
    status: status === "CLOSED" || status === "UPDATED" ? status : "NEW",
    statusLabel: localized("INCIDENT_STATUS"),
    content: localized("CONTENT"),
    date: `${text("ANNOUNCEMENT_DATE")}+08:00`,
    latitude: coordinate("LATITUDE", 90),
    longitude: coordinate("LONGITUDE", 180),
  };
};
