import type { AccountType, Channel, ChannelKey, Sentiment } from "./types";

const nf = new Intl.NumberFormat("en-GB");
const compact = new Intl.NumberFormat("en-GB", { notation: "compact", maximumFractionDigits: 1 });
const dec1 = new Intl.NumberFormat("en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const fmt = (n: number) => nf.format(n);
export const fmtCompact = (n: number) => compact.format(n);
export const fmtPct = (n: number) => `${dec1.format(n)}%`;
export const fmtSigned = (n: number) => (n > 0 ? `+${dec1.format(n)}` : dec1.format(n));

const monthShort = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const fullDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const dateTime = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

/** "2026-09-24" -> "24 Sep" (dates from the API are already WIB calendar days). */
export const fmtDay = (ymd: string) => monthShort.format(new Date(`${ymd}T00:00:00Z`));
export const fmtDayLong = (ymd: string) => fullDate.format(new Date(`${ymd}T00:00:00Z`));
/** "13 Nov to 19 November 2026". The start keeps its year when it differs, so a 1-year period never reads backwards. */
export const fmtPeriod = (p: { from: string; to: string }) =>
  p.from === p.to
    ? fmtDayLong(p.from)
    : `${p.from.slice(0, 4) === p.to.slice(0, 4) ? fmtDay(p.from) : `${fmtDay(p.from)} ${p.from.slice(0, 4)}`} to ${fmtDayLong(p.to)}`;
export const fmtDateTime = (iso: string) => `${dateTime.format(new Date(iso))} WIB`;

export const CHANNEL_LABEL: Record<Channel, string> = {
  X: "X",
  TIKTOK: "TikTok",
  INSTAGRAM: "Instagram",
  ONLINE_NEWS: "Online News",
  FACEBOOK: "Facebook",
  YOUTUBE: "YouTube",
  BLOG: "Blog",
};

/** Channel keys from rankings and the executive matrix, where Facebook groups have their own column. */
export const channelKeyLabel = (k: ChannelKey | string) =>
  k === "FACEBOOK_GROUP" ? "Facebook groups" : (CHANNEL_LABEL[k as Channel] ?? k);

export const SENTIMENT_LABEL: Record<Sentiment, string> = {
  POSITIVE: "Positive",
  NEUTRAL: "Neutral",
  NEGATIVE: "Negative",
};

export const SENTIMENT_COLOR: Record<Sentiment, string> = {
  POSITIVE: "var(--pos)",
  NEUTRAL: "var(--neu)",
  NEGATIVE: "var(--neg)",
};

/** Links from mention data (Excel, Zanroo): only http(s) is rendered, so javascript:/data: URLs can't run. */
export const webUrl = (u: string | null | undefined) => (u && /^https?:\/\//i.test(u.trim()) ? u.trim() : null);

export const TYPE_LABEL: Record<AccountType, string> = {
  KOL: "KOL",
  MEDIA: "Media",
  OFFICIAL: "Official",
  OTHER: "Public",
};

/** "INNER JAKARTA" -> "Inner Jakarta" (the client's area master is upper case). */
export const titleCase = (s: string) =>
  s.toLowerCase().replace(/(^|[\s(/-])(\p{L})/gu, (_: string, a: string, b: string) => a + b.toUpperCase());
