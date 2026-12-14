"use client";

import useSWR from "swr";
import { Segmented } from "@/components/segmented";
import { Notice, Skeleton } from "@/components/ui";
import { fetcher } from "@/lib/api";
import { type Filters, filterQuery } from "@/lib/filters";
import { channelKeyLabel, fmt, fmtDay, fmtPeriod, fmtSigned, titleCase } from "@/lib/format";
import type { RankCompare, RankDimension, Ranking, RankItem } from "@/lib/types";

export const COMPARE_LABEL: Record<RankCompare, string> = {
  wow: "Week on week",
  mom: "Month on month",
  yoy: "Year on year",
};

export function CompareControl({ value, onChange }: { value: RankCompare; onChange: (v: RankCompare) => void }) {
  return (
    <Segmented
      label="Compare"
      size="sm"
      value={value}
      onChange={onChange}
      options={[
        { value: "wow", label: "WoW" },
        { value: "mom", label: "MoM" },
        { value: "yoy", label: "YoY" },
      ]}
    />
  );
}

/** ▲ 2 / ▼ 1 / – / NEW: the move in the ranking against the previous window. */
export function RankMove({ item }: { item: Pick<RankItem, "status" | "deltaRank"> }) {
  if (!item.status) return <span className="text-xs text-muted">–</span>;
  if (item.status === "new")
    return <span className="rounded-full bg-accent-soft px-1.5 py-0.5 text-[0.6875rem] font-semibold text-accent">NEW</span>;
  if (item.status === "same")
    return (
      <span className="text-xs text-muted" aria-label="Same rank">
        –
      </span>
    );
  const up = item.status === "up";
  return (
    <span className={`num text-xs font-semibold ${up ? "text-pos" : "text-neg"}`} aria-label={`${up ? "Up" : "Down"} ${Math.abs(item.deltaRank ?? 0)}`}>
      {up ? "▲" : "▼"} {Math.abs(item.deltaRank ?? 0)}
    </span>
  );
}

function VolumeChange({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="text-muted">–</span>;
  return <span className={`num ${pct > 0 ? "text-ink" : pct < 0 ? "text-muted" : "text-muted"}`}>{fmtSigned(pct)}%</span>;
}

const labelOf = (dimension: RankDimension, label: string) =>
  dimension === "channel" ? channelKeyLabel(label) : ["circle", "region", "area"].includes(dimension) ? titleCase(label) : label;

export function useRanking(projectId: number, filters: Filters, dimension: RankDimension, compare: RankCompare, min = 3) {
  return useSWR<Ranking>(
    `/api/projects/${projectId}/analytics/ranking?${filterQuery(filters, { dimension, compare, min })}`,
    fetcher,
    { keepPreviousData: true },
  );
}

/** Ranking table with the change in rank and volume. `limit` shortens it for summary pages. */
export function RankingTable({
  data,
  error,
  limit,
  onPick,
}: {
  data?: Ranking;
  error?: Error;
  limit?: number;
  onPick?: (item: RankItem) => void;
}) {
  if (error) return <Notice tone="error">Couldn&apos;t load the ranking: {error.message}</Notice>;
  if (!data) return <Skeleton className="h-64" />;
  const items = limit ? data.items.slice(0, limit) : data.items;
  return (
    <div>
      <p className="mb-3 text-xs text-muted">
        {fmtPeriod(data.period.current)} against {fmtDay(data.period.previous.from)} – {fmtDay(data.period.previous.to)}
        {data.period.previous.from.slice(0, 4) !== data.period.current.from.slice(0, 4) ? ` ${data.period.previous.from.slice(0, 4)}` : ""}.
        {data.minMentions > 1 ? ` Ranked from ${data.minMentions} mentions.` : ""}
      </p>
      {!data.enoughHistory && (
        <p className="mb-3 rounded-lg bg-surface px-3 py-2 text-xs text-muted">
          No data in the earlier window, so moves in the ranking can&apos;t be shown yet.
        </p>
      )}
      {items.length === 0 ? (
        <p className="text-sm text-muted">Nothing to rank in this window with the current filters.</p>
      ) : (
        <div className="-mx-4 overflow-x-auto px-4 md:-mx-5 md:px-5">
          <table className={`w-full text-sm ${limit ? "min-w-[26rem]" : "min-w-[34rem]"}`}>
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="w-12 py-2 pr-2 font-semibold">Rank</th>
                <th className="w-16 py-2 pr-2 font-semibold">Move</th>
                <th className="py-2 pr-3 font-semibold">Name</th>
                <th className="px-3 py-2 text-right font-semibold">Mentions</th>
                {!limit && <th className="px-3 py-2 text-right font-semibold">Before</th>}
                <th className="px-3 py-2 text-right font-semibold">Change</th>
                <th className="py-2 pl-3 text-right font-semibold">{limit ? "Net" : "Net sentiment"}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.key} className="border-b border-line last:border-0">
                  <td className="num py-2.5 pr-2 font-semibold">{i.rank}</td>
                  <td className="py-2.5 pr-2">
                    <RankMove item={i} />
                    {i.rankPrev !== null && i.status !== "same" && (
                      <span className="t-caption block text-muted">was {i.rankPrev}</span>
                    )}
                  </td>
                  <td className="max-w-[16rem] truncate py-2.5 pr-3 font-medium" title={i.label}>
                    {onPick ? (
                      <button type="button" onClick={() => onPick(i)} className="truncate text-left hover:underline">
                        {labelOf(data.dimension, i.label)}
                      </button>
                    ) : (
                      labelOf(data.dimension, i.label)
                    )}
                  </td>
                  <td className="num px-3 py-2.5 text-right font-semibold">{fmt(i.total)}</td>
                  {!limit && <td className="num px-3 py-2.5 text-right text-muted">{fmt(i.countPrev)}</td>}
                  <td className="px-3 py-2.5 text-right">
                    <VolumeChange pct={i.deltaPct} />
                  </td>
                  <td className={`num py-2.5 pl-3 text-right ${i.netSentiment < 0 ? "text-neg" : i.netSentiment > 0 ? "text-pos" : "text-muted"}`}>
                    {fmtSigned(i.netSentiment)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!limit && data.dropped.length > 0 && (
        <p className="mt-3 text-xs text-muted">
          Out of the ranking:{" "}
          {data.dropped.map((d, n) => (
            <span key={d.key}>
              {n > 0 && ", "}
              <span className="font-semibold text-ink">{labelOf(data.dimension, d.label)}</span> (was {d.rankPrev}, {fmt(d.countPrev)} →{" "}
              {fmt(d.total)})
            </span>
          ))}
          .
        </p>
      )}
    </div>
  );
}
