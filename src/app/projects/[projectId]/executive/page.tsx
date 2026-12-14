"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import useSWR from "swr";
import { ChipGroup } from "@/components/segmented";
import { CompareControl, RankingTable, useRanking } from "@/components/ranking";
import { BrandName, btnPrimary, btnQuiet, Delta, Notice, PageHeader, Panel, SentimentChip, Skeleton } from "@/components/ui";
import { apiSend, fetcher } from "@/lib/api";
import { filterBody, filterQuery, useFilters } from "@/lib/filters";
import { channelKeyLabel, fmt, fmtDateTime, fmtDay, fmtPct, fmtPeriod, fmtSigned, titleCase, webUrl } from "@/lib/format";
import { useAccess } from "@/lib/permissions";
import { useProjectId } from "@/lib/project";
import type { BigMoments, Executive, ExecutiveBrief, MomentResult, Position, Prices, Priority, RankCompare, ThreadType } from "@/lib/types";

const POSITION: Record<Position, { label: string; cls: string }> = {
  leading: { label: "Leading", cls: "bg-pos/12 text-pos" },
  near: { label: "Near", cls: "bg-[#ca8a04]/12 text-[#a16207] dark:text-[#facc15]" },
  behind: { label: "Behind", cls: "bg-neg/10 text-neg" },
};

const THREAD: Record<ThreadType, { label: string; color: string; hint: string }> = {
  complaint: { label: "Complaint", color: "var(--neg)", hint: "reports a problem or criticises an operator" },
  question: { label: "Question", color: "#ca8a04", hint: "asks something" },
  discussion: { label: "Discussion", color: "var(--neu)", hint: "anything else" },
  praise: { label: "Praise", color: "var(--pos)", hint: "positive about an operator" },
};

const RESULT: Record<MomentResult, { label: string; cls: string }> = {
  won: { label: "Own brand won", cls: "bg-pos/12 text-pos" },
  lost: { label: "Competitor won", cls: "bg-neg/10 text-neg" },
  absent: { label: "Own brand absent", cls: "bg-surface text-muted" },
  "no-posts": { label: "No brand posts", cls: "bg-surface text-muted" },
  "no-data": { label: "No data", cls: "text-muted/70" },
};

const PRIORITY: Record<Priority, string> = {
  high: "bg-neg/10 text-neg",
  medium: "bg-[#ca8a04]/12 text-[#a16207] dark:text-[#facc15]",
  low: "bg-surface text-muted",
};

const rupiah = (n: number) => `Rp${fmt(n)}`;

function Pill({ className, children }: { className: string; children: React.ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold ${className}`}>{children}</span>;
}

/** Link to another page with the current filters. */
function usePageHref(projectId: number) {
  const params = useSearchParams();
  return (slug: string) => `/projects/${projectId}/${slug === "overview" ? "overview" : slug}${params.toString() ? `?${params}` : ""}`;
}

const REMARK = {
  leading: { label: "Leading", cls: "bg-pos/12 text-pos" },
  top: { label: "Other top tier", cls: "bg-[#ca8a04]/12 text-[#a16207] dark:text-[#facc15]" },
  behind: { label: "Behind", cls: "bg-neg/10 text-neg" },
} as const;

function PositionMatrix({ data }: { data: Executive["matrix"] }) {
  if (!data.brands.length) return <p className="text-sm text-muted">No brand is named in this period.</p>;
  // Overall remark: the most-mentioned brand leads, the next one is the other top tier, the rest trail.
  const order = [...data.brands].sort((a, b) => b.total - a.total).map((b) => b.brandId);
  const remarkOf = (id: number): keyof typeof REMARK => (order[0] === id ? "leading" : order[1] === id ? "top" : "behind");
  return (
    <div className="-mx-4 overflow-x-auto px-4 md:-mx-5 md:px-5">
      <table className="w-full min-w-[36rem] text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs text-muted">
            <th className="py-2 pr-3 font-semibold">Brand</th>
            {data.channels.map((c) => (
              <th key={c.channel} className="px-2 py-2 font-semibold">
                {channelKeyLabel(c.channel)} share
                {!c.measured && <span className="block font-normal">under {data.minChannelMentions} mentions</span>}
              </th>
            ))}
            <th className="px-2 py-2 text-right font-semibold">Group threads</th>
            <th className="py-2 pl-3 font-semibold">Remarks</th>
          </tr>
        </thead>
        <tbody>
          {data.brands.map((b) => (
            <tr key={b.brandId} className="border-b border-line last:border-0">
              <td className="py-2.5 pr-3 font-semibold">
                <BrandName name={b.name} own={b.isOwn} />
              </td>
              {b.cells.map((c) => (
                <td key={c.channel} className="px-2 py-2.5">
                  {c.mentions ? (
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="num font-semibold">{fmtPct(c.share)}</span>
                      {c.position && <Pill className={POSITION[c.position].cls}>{POSITION[c.position].label}</Pill>}
                    </span>
                  ) : (
                    <span className="text-muted">–</span>
                  )}
                </td>
              ))}
              <td className="num px-2 py-2.5 text-right">{b.groupThreads ? fmt(b.groupThreads) : "–"}</td>
              <td className="py-2.5 pl-3">
                <Pill className={REMARK[remarkOf(b.brandId)].cls}>{REMARK[remarkOf(b.brandId)].label}</Pill>
                <span className="t-caption block text-muted">
                  {b.leading} leading · {b.behind} behind · {b.measured} measured
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="t-caption mt-2 text-muted">
        Share of brand mentions in each channel. Near = at least {Math.round(data.nearRatio * 100)}% of the leader&apos;s share.
      </p>
    </div>
  );
}

function ThreadTypes({ data, topics }: { data: Executive["threadTypes"]; topics: Executive["mainTopics"] }) {
  const max = Math.max(1, ...topics.map((t) => t.total));
  return (
    <div className="space-y-5">
      <ul className="space-y-2.5">
        {data.types.map((t) => (
          <li key={t.type} className="grid grid-cols-[6.5rem_1fr_5.5rem] items-center gap-3 text-sm" title={THREAD[t.type].hint}>
            <span className="font-medium">{THREAD[t.type].label}</span>
            <span className="h-2.5 overflow-hidden rounded-full bg-line">
              <span className="block h-full rounded-full" style={{ width: `${t.share}%`, background: THREAD[t.type].color }} />
            </span>
            <span className="num text-right text-muted">
              <span className="font-semibold text-ink">{fmt(t.total)}</span> · {Math.round(t.share)}%
            </span>
          </li>
        ))}
      </ul>
      {topics.length > 0 && (
        <div>
          <p className="t-label mb-2 text-muted">Main topics</p>
          <ul className="space-y-2">
            {topics.map((t) => (
              <li key={t.categoryId} className="grid grid-cols-[minmax(6.5rem,10rem)_1fr_3rem] items-center gap-3 text-sm">
                <span className="truncate">{t.name}</span>
                <span className="h-2 overflow-hidden rounded-full bg-line">
                  <span className="block h-full rounded-full bg-muted/60" style={{ width: `${(t.total / max) * 100}%` }} />
                </span>
                <span className="num text-right font-semibold">{fmt(t.total)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="t-caption text-muted">
        Complaint = negative post; question = asks something; praise = positive; discussion = the rest. Of the {fmt(data.own)} mentions naming
        an own brand, {fmtPct(data.types.find((t) => t.type === "complaint")?.ownShare ?? 0)} are complaints.
      </p>
    </div>
  );
}

function MostDiscussed({ items }: { items: Executive["mostDiscussed"] }) {
  if (!items.length) return <p className="text-sm text-muted">No threads with comments in this period.</p>;
  return (
    <ul className="space-y-2.5">
      {items.map((d) => {
        const url = webUrl(d.url);
        return (
          <li key={d.id} className="rounded-[10px] bg-surface p-3">
            <p className="text-xs text-muted">
              {d.where && d.channel === "FACEBOOK_GROUP" ? d.where : channelKeyLabel(d.channel)} · {fmtDay(d.date)} ·{" "}
              <span className="num">{fmt(d.comments)} comments</span> · {THREAD[d.type].label}
              {d.brands.length > 0 && <> · {d.brands.map((b) => b.name).join(" / ")}</>}
            </p>
            <p className="mt-1 line-clamp-2 text-sm font-semibold leading-snug">
              {url ? (
                <a href={url} target="_blank" rel="noreferrer noopener" className="hover:underline">
                  {d.title || "Open post"}
                </a>
              ) : (
                d.title
              )}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

function PricesPanel({ data }: { data?: Prices }) {
  if (!data) return <Skeleton className="h-40" />;
  if (!data.rows.length)
    return <p className="text-sm text-muted">No package prices with a quota were named in posts of this period ({fmt(data.postsRead)} posts read).</p>;
  return (
    <div>
      <ul className="space-y-3">
        {data.rows.map((r) => (
          <li key={`${r.quotaGb}-${r.days}`} className="text-sm">
            <p className="font-semibold">
              {fmt(r.quotaGb)} GB{r.days ? `, ${r.days} days` : ""}
              {r.verdict === "same" && <Pill className="ml-2 bg-surface text-muted">Same price</Pill>}
              {r.verdict === "own-cheaper" && <Pill className="ml-2 bg-pos/12 text-pos">Own brand cheaper</Pill>}
              {r.verdict === "competitor-cheaper" && <Pill className="ml-2 bg-neg/10 text-neg">Competitor cheaper</Pill>}
            </p>
            <ul className="mt-1 space-y-0.5 text-xs">
              {r.offers.map((o) => {
                const url = webUrl(o.url);
                return (
                  <li key={o.brand} className="flex flex-wrap items-baseline gap-x-2">
                    <BrandName name={o.brand} own={o.isOwn} />
                    {url ? (
                      <a href={url} target="_blank" rel="noreferrer noopener" className="num font-semibold hover:underline">
                        {rupiah(o.price)}
                      </a>
                    ) : (
                      <span className="num font-semibold">{rupiah(o.price)}</span>
                    )}
                    <span className="num text-muted">{rupiah(o.pricePerGb)}/GB</span>
                    <span className="text-muted">{o.source === "owned" ? "advertised" : "quoted in a post"}</span>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
      <p className="t-caption mt-3 text-muted">
        Quota and price pairs found in {fmt(data.offersFound)} places across {fmt(data.postsRead)} posts. Advertised = brand account; quoted =
        users and resellers. Prices open their post.
      </p>
    </div>
  );
}

function Moments({ projectId }: { projectId: number }) {
  const { filters } = useFilters();
  const [year, setYear] = useState<number | undefined>(undefined);
  const [all, setAll] = useState(false);
  const { data, error } = useSWR<BigMoments>(
    `/api/projects/${projectId}/executive/moments?${filterQuery(filters, { year })}`,
    fetcher,
    { keepPreviousData: true },
  );
  if (error) return <Notice tone="error">Couldn&apos;t load big moments: {error.message}</Notice>;
  if (!data) return <Skeleton className="h-64" />;
  const y = data.year;
  const outside = data.moments.filter((m) => m.result === "no-data").length;
  const shown = all ? data.moments : data.moments.filter((m) => m.result !== "no-data");
  return (
    <Panel
      title={`Big moments in ${y}`}
      aside={
        <span className="flex items-center gap-2">
          <button type="button" onClick={() => setYear(y - 1)} className={`${btnQuiet} min-h-8 px-3 text-xs`} aria-label="Previous year">
            ◂ {y - 1}
          </button>
          <button type="button" onClick={() => setYear(y + 1)} className={`${btnQuiet} min-h-8 px-3 text-xs`} aria-label="Next year">
            {y + 1} ▸
          </button>
        </span>
      }
    >
      <p className="-mt-2 mb-3 text-xs text-muted">
        Own brands against the strongest competitor on posts from brand accounts, per moment. Pick a channel in Filters to compare one channel.
        {data.dataFrom ? ` Data covers ${fmtDay(data.dataFrom)} ${data.dataFrom.slice(0, 4)} to ${fmtDay(data.dataTo!)} ${data.dataTo!.slice(0, 4)}.` : ""}
      </p>
      <div className="-mx-4 overflow-x-auto px-4 md:-mx-5 md:px-5">
        <table className="w-full min-w-[44rem] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="py-2 pr-3 font-semibold">Moment</th>
              <th className="px-3 py-2 text-right font-semibold">Own posts</th>
              <th className="px-3 py-2 text-right font-semibold">Own share</th>
              <th className="px-3 py-2 text-right font-semibold">Reaction</th>
              <th className="px-3 py-2 font-semibold">Strongest competitor</th>
              <th className="px-3 py-2 font-semibold">Conversation</th>
              <th className="py-2 pl-3 font-semibold">Result</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={7} className="py-4 text-sm text-muted">
                  No moment of {y} falls inside the uploaded data.
                </td>
              </tr>
            )}
            {shown.map((m) => (
              <tr key={m.key} className={`border-b border-line last:border-0 ${m.result === "no-data" ? "text-muted" : ""}`}>
                <td className="py-2.5 pr-3">
                  <span className="font-semibold">{m.name}</span>
                  <span className="t-caption block text-muted">{m.from === m.to ? fmtDay(m.from) : `${fmtDay(m.from)} – ${fmtDay(m.to)}`}</span>
                </td>
                <td className="num px-3 py-2.5 text-right">{m.own ? fmt(m.own.posts) : "–"}</td>
                <td className="num px-3 py-2.5 text-right font-semibold">{m.own && m.own.posts ? fmtPct(m.own.share) : "–"}</td>
                <td className="num px-3 py-2.5 text-right">{m.own?.reaction ? `${m.own.reaction.toFixed(1)}×` : "–"}</td>
                <td className="px-3 py-2.5 text-xs">
                  {m.competitor ? (
                    <>
                      <span className="font-semibold text-ink">{m.competitor.name}</span>
                      <span className="block text-muted">
                        {fmt(m.competitor.posts)} posts · {fmtPct(m.competitor.share)}
                      </span>
                    </>
                  ) : m.result === "no-data" ? (
                    ""
                  ) : (
                    <span className="text-muted">No competitor post</span>
                  )}
                </td>
                <td className="px-3 py-2.5 text-xs text-muted">
                  {m.conversation && m.conversation.total ? (
                    <>
                      Own {fmtPct(m.conversation.ownSov)}
                      {m.conversation.leader && (
                        <span className="block">
                          {m.conversation.leader.name} {fmtPct(m.conversation.leader.sov)}
                        </span>
                      )}
                    </>
                  ) : (
                    ""
                  )}
                </td>
                <td className="py-2.5 pl-3">
                  <Pill className={RESULT[m.result].cls}>{RESULT[m.result].label}</Pill>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {outside > 0 && (
        <button type="button" onClick={() => setAll((v) => !v)} className="mt-2 text-xs font-semibold text-ink underline">
          {all ? "Hide moments outside the data" : `Show ${outside} moments outside the data`}
        </button>
      )}
      <p className="t-caption mt-2 text-muted">
        Own share = own brands&apos; part of the engagement on brand-account posts during the moment. Reaction = engagement per own post against
        the year&apos;s usual. Conversation = share of all mentions. Moment dates are a placeholder calendar.
      </p>
    </Panel>
  );
}

/** Engagement index pill: green = the topic engages better than the brand's usual, red = worse. */
function IndexPill({ v }: { v: number | null }) {
  if (v === null) return null;
  const cls = v >= 1.3 ? "bg-pos/12 text-pos" : v < 0.9 ? "bg-neg/10 text-neg" : "bg-[#ca8a04]/12 text-[#a16207] dark:text-[#facc15]";
  return <Pill className={`num mt-1 ${cls}`}>{v.toFixed(1)}×</Pill>;
}

function TopicByBrand({ data }: { data: Executive["topicByBrand"] }) {
  if (!data.topics.length || !data.brands.length)
    return <p className="text-sm text-muted">No topic categories with brand mentions in this period.</p>;
  return (
    <div className="-mx-4 overflow-x-auto px-4 md:-mx-5 md:px-5">
      <table className="w-full min-w-[40rem] text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs text-muted">
            <th className="py-2 pr-3 font-semibold">Topic</th>
            {data.brands.map((b) => (
              <th key={b.brandId} className={`px-2 py-2 text-right font-semibold ${b.isOwn ? "text-neg" : ""}`}>
                {b.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.topics.map((t) => (
            <tr key={t.categoryId} className="border-b border-line last:border-0 align-top">
              <td className="py-2.5 pr-3 font-semibold">{t.name}</td>
              {data.brands.map((b) => {
                const c = t.cells[b.brandId];
                return (
                  <td key={b.brandId} className="px-2 py-2.5 text-right">
                    <span className="num block font-semibold">{c ? `${Math.round(c.share)}%` : "0%"}</span>
                    {c && <IndexPill v={c.index} />}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="t-caption mt-2 text-muted">
        % = share of the brand&apos;s mentions about the topic (a mention can be in more than one topic). × = engagement per mention on the topic
        against the brand&apos;s own average: above 1.0× the topic engages better than usual. Shown from 3 mentions.
      </p>
    </div>
  );
}

type Tone = "good" | "warn" | "bad" | "info";
const TONE: Record<Tone, string> = {
  good: "bg-pos",
  warn: "bg-[#ca8a04]",
  bad: "bg-neg",
  info: "bg-muted/50",
};

/** Four plain-language verdicts for management: where we stand at a glance. */
function Scorecard({ data }: { data: Executive }) {
  const h = data.headline;
  const ranked = [...data.matrix.brands].sort((a, b) => b.total - a.total);
  const all = ranked.reduce((s, b) => s + b.total, 0) || 1;
  const leader = ranked[0];
  const topRival = ranked.find((b) => !b.isOwn);
  const ownLeads = !!leader?.isOwn;
  const rivalShare = topRival ? (topRival.total / all) * 100 : 0;
  const complaints = data.threadTypes.types.find((t) => t.type === "complaint");
  const ownComplaint = complaints?.ownShare ?? 0;
  const cards: { label: string; value: string; tone: Tone; verdict: string; detail: React.ReactNode }[] = [
    {
      label: "Share of voice",
      value: fmtPct(h.ownSov),
      tone: ownLeads ? "good" : h.ownSov >= rivalShare * 0.8 ? "warn" : "bad",
      verdict: ownLeads ? "Own brands lead the conversation" : topRival ? `Behind ${topRival.name}` : "No competitor named",
      detail: topRival && !ownLeads ? `${topRival.name} holds ${fmtPct(rivalShare)} of brand mentions` : `${fmt(h.ownMentions)} mentions of own brands`,
    },
    {
      label: "Net sentiment",
      value: fmtSigned(h.netSentiment),
      tone: h.netSentiment >= 10 ? "good" : h.netSentiment <= -10 ? "bad" : "warn",
      verdict: h.netSentiment >= 10 ? "Mostly positive" : h.netSentiment <= -10 ? "Mostly negative" : "Mixed, mostly neutral",
      detail: <Delta value={h.netSentimentChange} unit="pts" />,
    },
    {
      label: "Complaints about own brands",
      value: fmtPct(ownComplaint),
      tone: ownComplaint < 10 ? "good" : ownComplaint < 20 ? "warn" : "bad",
      verdict: ownComplaint < 10 ? "Under control" : ownComplaint < 20 ? "Watch" : "Needs action",
      detail: `${fmtPct(h.negativeShare)} of all mentions are negative`,
    },
    {
      label: "Conversation volume",
      value: fmt(h.mentions),
      tone: "info",
      verdict: h.mentionsChange === null ? "First period with data" : h.mentionsChange > 0 ? "Growing" : "Shrinking",
      detail: <Delta value={h.mentionsChange} />,
    },
  ];
  return (
    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((c) => (
        <div key={c.label} className="glass rounded-[18px] p-4 md:p-5">
          <dt className="t-label flex items-center gap-2 text-muted">
            <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${TONE[c.tone]}`} />
            {c.label}
          </dt>
          <dd className="t-figure num mt-2">{c.value}</dd>
          <dd className="mt-1 font-semibold leading-snug">{c.verdict}</dd>
          <dd className="t-caption mt-1 text-muted">{c.detail}</dd>
        </div>
      ))}
    </dl>
  );
}

function ActionPlan({ brief }: { brief: ExecutiveBrief }) {
  const [show, setShow] = useState<"top" | "high" | "all">("top");
  const [owner, setOwner] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const owners = brief.divisions.filter((d) => brief.actions.some((a) => a.owner === d));
  let list = brief.actions.filter((a) => !owner || a.owner === owner);
  if (show === "high") list = list.filter((a) => a.priority === "high");
  if (show === "top") list = list.slice(0, 6);
  const evidence = new Map(brief.evidence.map((e) => [e.id, e]));
  return (
    <Panel title="Action plan: what to fix first">
      <p className="-mt-2 mb-3 text-xs text-muted">Ranked by priority, then by how many customers each issue touches. Every action links to its evidence.</p>
      <div className="mb-4 space-y-2">
        <ChipGroup
          single
          items={[
            { key: "top", label: "Top 6", on: show === "top", onClick: () => setShow("top") },
            { key: "high", label: "High priority", on: show === "high", onClick: () => setShow("high") },
            { key: "all", label: "All", on: show === "all", onClick: () => setShow("all") },
          ]}
        />
        <ChipGroup
          single
          items={[
            { key: "all", label: "All divisions", on: !owner, onClick: () => setOwner(null) },
            ...owners.map((o) => ({ key: o, label: o, on: owner === o, onClick: () => setOwner(o) })),
          ]}
        />
      </div>
      {list.length === 0 ? (
        <p className="text-sm text-muted">No actions for this choice.</p>
      ) : (
        <ol className="divide-y divide-line">
          {list.map((a) => {
            const i = brief.actions.indexOf(a);
            const cited = a.citations.map((id) => evidence.get(id)).filter((e) => !!e);
            return (
              <li key={i} className="grid gap-3 py-4 md:grid-cols-[1fr_14rem]">
                <div className="min-w-0">
                  <p className="font-semibold leading-snug">
                    <span className="num mr-2 text-muted">{i + 1}</span>
                    {a.scope && <span className="t-label mr-2 text-accent">{a.scope}</span>}
                    {a.title}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-ink/85">{a.body}</p>
                  <p className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    <Pill className={PRIORITY[a.priority]}>{a.priority === "high" ? "High priority" : a.priority === "medium" ? "Medium" : "Low"}</Pill>
                    <Pill className="bg-surface text-muted">Owner: {a.owner}</Pill>
                    {cited.length > 0 && (
                      <button type="button" onClick={() => setOpen(open === i ? null : i)} className="font-semibold text-accent hover:underline" aria-expanded={open === i}>
                        {open === i ? "Hide the evidence" : "See the evidence →"}
                      </button>
                    )}
                  </p>
                  {open === i && (
                    <ul className="mt-2 space-y-2">
                      {cited.map((e) => (
                        <li key={e!.id} className="rounded-[10px] bg-surface p-2.5 text-xs">
                          <span className="text-muted">
                            {e!.author ?? "Unknown author"} · {channelKeyLabel(e!.channel)} · {fmtDateTime(e!.date)}
                          </span>{" "}
                          <SentimentChip s={e!.sentiment} />
                          <span className="mt-1 block break-words text-sm">
                            {webUrl(e!.url) ? (
                              <a href={webUrl(e!.url)!} target="_blank" rel="noreferrer noopener" className="hover:underline">
                                {e!.text || "Open post"}
                              </a>
                            ) : (
                              e!.text
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <dl className="grid grid-cols-[4rem_1fr] gap-x-2 gap-y-1 self-start text-xs">
                  <dt className="text-muted">Target</dt>
                  <dd className="font-semibold">{a.target || "–"}</dd>
                  <dt className="text-muted">Effort</dt>
                  <dd className="font-semibold capitalize">{a.effort}</dd>
                </dl>
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}

export default function ExecutivePage() {
  const projectId = useProjectId();
  const { filters } = useFilters();
  const { can } = useAccess(projectId);
  const href = usePageHref(projectId);
  const q = filterQuery(filters);
  const { data, error } = useSWR<Executive>(`/api/projects/${projectId}/executive?${q}`, fetcher, { keepPreviousData: true });
  const prices = useSWR<Prices>(`/api/projects/${projectId}/executive/prices?${q}`, fetcher, { keepPreviousData: true });
  const brief = useSWR<{ brief: ExecutiveBrief | null }>(`/api/projects/${projectId}/executive/brief?${q}`, fetcher);
  const [compare, setCompare] = useState<RankCompare>("wow");
  const topicRank = useRanking(projectId, filters, "topic", compare);
  const [writing, setWriting] = useState(false);
  const [writeErr, setWriteErr] = useState<string | null>(null);
  const b = brief.data?.brief;

  async function write() {
    setWriting(true);
    setWriteErr(null);
    try {
      const fresh = await apiSend<ExecutiveBrief>(`/api/projects/${projectId}/executive/brief`, "POST", { filter: filterBody(filters) });
      await brief.mutate({ brief: fresh }, { revalidate: false });
    } catch (e) {
      setWriteErr((e as Error).message);
    } finally {
      setWriting(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Executive summary"
        detail={data ? `${fmtPeriod(data.period)}. For management: where we stand, what moved and what to do first.` : undefined}
        actions={
          can("insights.generate") ? (
            <button type="button" onClick={write} disabled={writing || !data} className={btnPrimary}>
              {writing ? "Writing… (up to a minute)" : b ? "Write again" : "Write key messages and action plan"}
            </button>
          ) : undefined
        }
      />

      {error ? (
        <Notice tone="error">Couldn&apos;t load the executive summary: {error.message}</Notice>
      ) : !data ? (
        <Skeleton className="h-96" />
      ) : (
        <>
          {b && (
            <div className="glass rounded-[18px] p-5 md:p-6">
              <p className="t-label text-muted">In one sentence</p>
              <p className="mt-2 max-w-[60ch] text-[1.375rem] font-bold leading-[1.3] tracking-[-0.02em]">{b.keyMessages[0]?.title}</p>
            </div>
          )}
          <Scorecard data={data} />

          <div className="grid gap-5 xl:grid-cols-[2fr_3fr]">
            <Panel title="Key messages">
              {writeErr && <Notice tone="error">{writeErr}</Notice>}
              {!b ? (
                <p className="text-sm text-muted">
                  {brief.data === undefined
                    ? "Loading…"
                    : can("insights.generate")
                      ? "Not written for this period and filter yet. Use the button above; AI writes the key messages and the action plan from the numbers on this page."
                      : "Not written for this period and filter yet. Ask an analyst to write it."}
                </p>
              ) : (
                <>
                  <ol className="divide-y divide-line">
                    {b.keyMessages.map((k, i) => (
                      <li key={i} className="flex gap-3 py-3 first:pt-0">
                        <span className="num grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-semibold text-accent">{i + 1}</span>
                        <div className="min-w-0">
                          <p className="t-label text-muted">{k.section}</p>
                          <p className="mt-0.5 font-semibold leading-snug">{k.title}</p>
                          <p className="mt-1 text-sm text-ink/80">
                            {k.body}{" "}
                            <Link href={href(k.link)} className="font-semibold text-accent hover:underline">
                              Open
                            </Link>
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                  <p className="t-caption mt-2 text-muted">
                    Written by AI {fmtDateTime(b.createdAt)}
                    {b.model ? ` (${b.model})` : ""}. Check key numbers before you use them.
                  </p>
                </>
              )}
            </Panel>
            <Panel title="Position by brand and channel">
              <PositionMatrix data={data.matrix} />
            </Panel>
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <Panel title="What happened">
              {b ? (
                <ul className="list-disc space-y-2 pl-4 text-sm leading-relaxed">
                  {b.whatHappened.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">Written with the key messages.</p>
              )}
            </Panel>
            <Panel title="What to do">
              {b ? (
                <ol className="space-y-2 text-sm leading-relaxed">
                  {b.whatToDo.map((w, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="num grid h-5 w-5 shrink-0 place-items-center rounded-full bg-neg/10 text-[0.6875rem] font-semibold text-neg">{i + 1}</span>
                      {w}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted">Written with the key messages.</p>
              )}
            </Panel>
            <Panel title="Prices side by side">
              <PricesPanel data={prices.data} />
            </Panel>
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <Panel title="What kind of threads">
              <ThreadTypes data={data.threadTypes} topics={data.mainTopics} />
            </Panel>
            <Panel title="Most discussed threads" aside="Own brands first, then by comments">
              <MostDiscussed items={data.mostDiscussed} />
            </Panel>
          </div>

          <Panel title="Topics by brand" aside="What each brand is talked about, and what engages">
            <TopicByBrand data={data.topicByBrand} />
          </Panel>

          <div className="grid gap-5 xl:grid-cols-2">
            <Panel title="Delta ranking of topics" aside={<CompareControl value={compare} onChange={setCompare} />}>
              <RankingTable data={topicRank.data} error={topicRank.error} limit={8} />
              <Link href={href("rankings")} className="mt-3 inline-block text-xs font-semibold text-ink underline">
                All rankings
              </Link>
            </Panel>
            <Panel title="By region" aside={`${fmtPct(data.areas.locatedShare)} of mentions have a location`}>
              {data.areas.top.length === 0 ? (
                <p className="text-sm text-muted">No mentions with a location in this period.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {data.areas.top.map((a) => (
                    <li key={a.name} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                      <span className="font-medium">{titleCase(a.name)}</span>
                      <span className="flex gap-4">
                        <span className="num font-semibold">{fmt(a.total)}</span>
                        <span className={`num ${a.netSentiment < 0 ? "text-neg" : a.netSentiment > 0 ? "text-pos" : "text-muted"}`}>
                          net {fmtSigned(a.netSentiment)}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <Link href={href("areas")} className="mt-3 inline-block text-xs font-semibold text-ink underline">
                Area deep dive
              </Link>
            </Panel>
          </div>

          <Moments projectId={projectId} />

          {b ? (
            <ActionPlan brief={b} />
          ) : (
            <Panel title="Action plan: what to fix first">
              <p className="text-sm text-muted">Written by AI with the key messages: each action has an owner division, a target and its evidence.</p>
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
