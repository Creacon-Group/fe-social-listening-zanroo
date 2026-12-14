"use client";

import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import { CompareControl, RankingTable, useRanking } from "@/components/ranking";
import { ChipGroup } from "@/components/segmented";
import { BrandName, btnQuiet, KpiBand, Notice, PageHeader, Panel, SentimentBar, Skeleton } from "@/components/ui";
import { apiSend, fetcher } from "@/lib/api";
import { filterQuery, useFilters } from "@/lib/filters";
import { fmt, fmtPct, fmtPeriod, fmtSigned, titleCase } from "@/lib/format";
import { useAccess } from "@/lib/permissions";
import { useProjectId } from "@/lib/project";
import type { AreaNode, Areas, RankCompare } from "@/lib/types";

const tone = (n: number) => (n < 0 ? "text-neg" : n > 0 ? "text-pos" : "text-muted");
const UNPLACED = "Region not known";
const label = (s: string) => (s === UNPLACED ? s : titleCase(s));

function Change({ value, before }: { value: number | null; before: number }) {
  if (value === null) return <span className="text-muted">{before ? "–" : "new"}</span>;
  return <span className={value > 0 ? "text-ink" : "text-muted"}>{fmtSigned(value)}%</span>;
}

/** With location vs without, and where the location came from. */
function Coverage({ data }: { data: Areas }) {
  const parts = [
    { key: "hasc", label: "From Zanroo", value: data.sources.hasc, color: "var(--ink)" },
    { key: "text", label: "Named in the post", value: data.sources.text, color: "var(--accent)" },
    { key: "manual", label: "Set by hand", value: data.sources.manual, color: "var(--pos)" },
    { key: "none", label: "No location", value: data.unlocated, color: "var(--line)" },
  ];
  const total = Math.max(data.total, 1);
  return (
    <div>
      <div role="img" aria-label={parts.map((p) => `${p.label} ${fmt(p.value)}`).join(", ")} className="flex h-3 w-full gap-px overflow-hidden rounded-full bg-line">
        {parts.map((p) => (p.value ? <span key={p.key} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} className="h-full" /> : null))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted">
        {parts.map((p) => (
          <li key={p.key} className="flex items-center gap-1.5">
            <span aria-hidden className="h-2 w-2 rounded-full ring-1 ring-line ring-inset" style={{ background: p.color }} />
            {p.label} <span className="num font-semibold text-ink">{fmt(p.value)}</span> ({fmtPct((p.value / total) * 100)})
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * One row per region / area / city with volume, change, net sentiment and share of voice per brand.
 * The leading brand of each row is bold; own brands carry the highlighter.
 */
function SovTable({
  rows,
  brands,
  first,
  showParent,
  onPick,
}: {
  rows: AreaNode[];
  brands: Areas["brands"];
  first: string;
  showParent?: string;
  onPick?: (n: AreaNode) => void;
}) {
  if (!rows.length) return <p className="text-sm text-muted">No mentions with a location here in this period.</p>;
  return (
    <div className="-mx-4 overflow-x-auto px-4 md:-mx-5 md:px-5">
      <table className="w-full min-w-[44rem] text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs text-muted">
            <th className="py-2 pr-3 font-semibold">{first}</th>
            {showParent && <th className="px-2 py-2 font-semibold">{showParent}</th>}
            <th className="px-2 py-2 text-right font-semibold">Mentions</th>
            <th className="px-2 py-2 text-right font-semibold">Change</th>
            <th className="px-2 py-2 text-right font-semibold">Net</th>
            {brands.map((b) => (
              <th key={b.brandId} className="px-2 py-2 text-right font-semibold">
                <BrandName name={b.name} own={b.isOwn} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const lead = Math.max(0, ...Object.values(r.sov));
            return (
              <tr key={`${r.parent}-${r.name}`} className="border-b border-line last:border-0">
                <td className="py-2.5 pr-3 font-semibold">
                  {onPick ? (
                    <button type="button" onClick={() => onPick(r)} className="text-left hover:underline" title={`Filter to ${label(r.name)}`}>
                      {label(r.name)}
                    </button>
                  ) : (
                    label(r.name)
                  )}
                </td>
                {showParent && <td className="px-2 py-2.5 text-xs text-muted">{r.parent ? label(r.parent) : "–"}</td>}
                <td className="num px-2 py-2.5 text-right font-semibold">{fmt(r.total)}</td>
                <td className="num px-2 py-2.5 text-right">
                  <Change value={r.change} before={r.previousTotal} />
                </td>
                <td className={`num px-2 py-2.5 text-right ${tone(r.netSentiment)}`}>{r.total ? fmtSigned(r.netSentiment) : "–"}</td>
                {brands.map((b) => {
                  const v = r.sov[b.brandId];
                  return (
                    <td key={b.brandId} className={`num px-2 py-2.5 text-right ${v && v === lead ? "font-bold text-ink" : "text-muted"}`}>
                      {v ? fmtPct(v) : "–"}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="t-caption mt-2 text-muted">Share of voice = share of the mentions that name a brand. The leading brand of each row is bold.</p>
    </div>
  );
}

/** Finds places named in existing posts, in steps, until every mention was read. */
function DetectButton({ projectId, onDone }: { projectId: number; onDone: () => void }) {
  const [state, setState] = useState<{ busy: boolean; read: number; msg?: string }>({ busy: false, read: 0 });
  async function run() {
    setState({ busy: true, read: 0 });
    let afterId = 0;
    let read = 0;
    try {
      for (;;) {
        const r = await apiSend<{ processed: number; done: boolean; nextId: number | null; total?: number; located?: number }>(
          `/api/projects/${projectId}/locations/detect`,
          "POST",
          { afterId },
        );
        read += r.processed;
        setState({ busy: true, read });
        if (r.done) {
          setState({ busy: false, read, msg: `Done. ${fmt(r.located ?? 0)} of ${fmt(r.total ?? read)} mentions have a location.` });
          onDone();
          return;
        }
        afterId = r.nextId ?? 0;
      }
    } catch (e) {
      setState({ busy: false, read, msg: (e as Error).message });
    }
  }
  return (
    <span className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={run} disabled={state.busy} className={`${btnQuiet} min-h-9 px-3 text-xs`}>
        {state.busy ? `Reading posts… ${fmt(state.read)}` : "Detect locations again"}
      </button>
      {state.msg && (
        <span role="status" className="text-xs text-muted">
          {state.msg}
        </span>
      )}
    </span>
  );
}

export default function AreasPage() {
  const projectId = useProjectId();
  const { filters, setFilters } = useFilters();
  const { can } = useAccess(projectId);
  const { data, error, mutate } = useSWR<Areas>(`/api/projects/${projectId}/analytics/areas?${filterQuery(filters)}`, fetcher, {
    keepPreviousData: true,
  });
  const [compare, setCompare] = useState<RankCompare>("wow");
  const [rankBy, setRankBy] = useState<"region" | "area" | "city">("region");
  const ranking = useRanking(projectId, filters, rankBy, compare, 1);
  const [regionPick, setRegionPick] = useState<string | null>(null);

  const areas = data?.areas.filter((a) => !regionPick || a.parent === regionPick) ?? [];
  const regionsWithAreas = [...new Set(data?.areas.map((a) => a.parent).filter((p): p is string => !!p) ?? [])];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Areas"
        detail={
          data
            ? `${fmtPeriod(data.period)}. ${fmt(data.located)} of ${fmt(data.total)} mentions (${fmtPct(data.locatedShare)}) have a location, mapped to Indosat's circles, regions and areas.`
            : undefined
        }
        actions={
          can("settings.manage") ? (
            <DetectButton
              projectId={projectId}
              onDone={() => {
                void mutate();
                void ranking.mutate();
              }}
            />
          ) : undefined
        }
      />

      {error ? (
        <Notice tone="error">Couldn&apos;t load areas: {error.message}</Notice>
      ) : !data ? (
        <Skeleton className="h-96" />
      ) : (
        <>
          <KpiBand
            items={[
              { label: "With location", value: fmt(data.located), hint: `${fmtPct(data.locatedShare)} of all mentions` },
              { label: "Without location", value: fmt(data.unlocated), hint: `${fmtPct(100 - data.locatedShare)} of all mentions` },
              { label: "Named in the post", value: fmt(data.sources.text), hint: "Found by reading the text" },
              { label: "From Zanroo or by hand", value: fmt(data.sources.hasc + data.sources.manual), hint: "Zanroo location, or set by an analyst" },
            ]}
          />

          <Panel title="Mentions with and without a location">
            <Coverage data={data} />
            <p className="mt-3 text-xs text-muted">
              Most posts don&apos;t say where they come from, so area numbers describe the mentions that do.{" "}
              <button
                type="button"
                onClick={() => setFilters({ location: "unknown", regions: [], areas: [], provinces: [], cities: [] })}
                className="font-semibold text-ink underline"
              >
                Filter to mentions without a location
              </button>
              . Analysts can set the area of a post from its card on the Mentions page.
            </p>
          </Panel>

          {data.circles.length > 0 && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {data.circles.map((c) => (
                <div key={c.name} className="glass rounded-[18px] p-4">
                  <p className="t-label text-muted">{label(c.name)}</p>
                  <p className="t-figure num mt-2">{fmt(c.total)}</p>
                  <p className="mt-1 text-xs text-muted">
                    {fmtPct(c.share)} of located · <span className={tone(c.netSentiment)}>net {fmtSigned(c.netSentiment)}</span>
                  </p>
                  <div className="mt-2">
                    <SentimentBar counts={c} height="h-1.5" />
                  </div>
                </div>
              ))}
            </div>
          )}

          <Panel title="Share of voice by region">
            <SovTable
              rows={data.regions}
              brands={data.brands}
              first="Region"
              showParent="Circle"
              onPick={(r) => r.name !== UNPLACED && setFilters({ regions: [r.name], areas: [], location: undefined })}
            />
          </Panel>

          <Panel title="Share of voice by area">
            {regionsWithAreas.length > 1 && (
              <div className="mb-3">
                <ChipGroup
                  single
                  items={[
                    { key: "all", label: "All regions", on: !regionPick, onClick: () => setRegionPick(null) },
                    ...regionsWithAreas.map((r) => ({ key: r, label: label(r), on: regionPick === r, onClick: () => setRegionPick(r) })),
                  ]}
                />
              </div>
            )}
            <SovTable
              rows={areas}
              brands={data.brands}
              first="Area"
              showParent="Region"
              onPick={(a) => setFilters({ areas: [a.name], location: undefined })}
            />
            <p className="t-caption mt-1 text-muted">
              Mentions that name a city spanning several areas (for example Bekasi or Bandung) count for the region only.
            </p>
          </Panel>

          <div className="grid gap-5 xl:grid-cols-[3fr_2fr] [&>*]:min-w-0">
            <Panel title="Share of voice by city">
              <SovTable rows={data.cities.slice(0, 20)} brands={data.brands} first="City" showParent="Area / region" onPick={(c) => setFilters({ cities: [c.name] })} />
            </Panel>
            <Panel
              title="Ranking"
              aside={
                <span className="flex flex-wrap items-center gap-2">
                  <select
                    value={rankBy}
                    onChange={(e) => setRankBy(e.target.value as typeof rankBy)}
                    aria-label="Rank by"
                    className="min-h-8 rounded-lg bg-card px-2 text-xs ring-1 ring-line ring-inset"
                  >
                    <option value="region">Regions</option>
                    <option value="area">Areas</option>
                    <option value="city">Cities</option>
                  </select>
                  <CompareControl value={compare} onChange={setCompare} />
                </span>
              }
            >
              <RankingTable data={ranking.data} error={ranking.error} limit={10} />
              <Link href={`/projects/${projectId}/rankings`} className="mt-3 inline-block text-xs font-semibold text-ink underline">
                All rankings
              </Link>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
