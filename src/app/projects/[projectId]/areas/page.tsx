"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import useSWR from "swr";
import { Sheet } from "@/components/overlay";
import { CompareControl, RankingTable, useRanking } from "@/components/ranking";
import {
  BrandName,
  btnPrimary,
  btnQuiet,
  inputBase,
  KpiBand,
  Notice,
  PageHeader,
  Panel,
  SentimentBar,
  SentimentLegend,
  Skeleton,
} from "@/components/ui";
import { apiSend, fetcher } from "@/lib/api";
import { filterQuery, useFilters } from "@/lib/filters";
import { fmt, fmtPct, fmtPeriod, fmtSigned } from "@/lib/format";
import { useAccess } from "@/lib/permissions";
import { useLocationOptions, useProjectId } from "@/lib/project";
import type { Areas, LocationOptions, ProvinceStat, RankCompare } from "@/lib/types";

const tone = (n: number) => (n < 0 ? "text-neg" : n > 0 ? "text-pos" : "text-muted");

function Change({ value }: { value: number | null }) {
  if (value === null) return <span className="text-muted">new</span>;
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
      <div
        role="img"
        aria-label={parts.map((p) => `${p.label} ${fmt(p.value)}`).join(", ")}
        className="flex h-3 w-full gap-px overflow-hidden rounded-full bg-line"
      >
        {parts.map((p) =>
          p.value ? <span key={p.key} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} className="h-full" /> : null,
        )}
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

function ProvinceRow({ p, max, onOpen }: { p: ProvinceStat; max: number; onOpen: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="py-3">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(9rem,13rem)_1fr_auto] sm:items-center sm:gap-4">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex min-w-0 items-center gap-2 text-left font-semibold hover:underline"
        >
          <span aria-hidden className={`text-xs text-muted transition-transform ${open ? "rotate-90" : ""}`}>
            ▸
          </span>
          <span className="truncate">{p.name}</span>
        </button>
        <span className="block" style={{ width: `${Math.max((p.total / max) * 100, 2)}%` }}>
          <SentimentBar counts={p} />
        </span>
        <span className="flex flex-wrap items-baseline gap-x-4 text-sm sm:justify-end">
          <span className="num font-semibold">{fmt(p.total)}</span>
          <span className="num text-muted">{fmtPct(p.share)}</span>
          <span className={`num ${tone(p.netSentiment)}`}>net {fmtSigned(p.netSentiment)}</span>
          <span className="num t-caption">
            <Change value={p.change} />
          </span>
        </span>
      </div>
      {open && (
        <div className="mt-3 grid gap-4 rounded-lg bg-surface p-3 text-sm sm:grid-cols-3">
          <div>
            <p className="t-label mb-1.5 text-muted">Cities</p>
            {p.cities.length ? (
              <ul className="space-y-1">
                {p.cities.map((c) => (
                  <li key={c.city} className="flex justify-between gap-2">
                    <span className="truncate">{c.city}</span>
                    <span className="num text-muted">{fmt(c.total)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted">Only the province is known.</p>
            )}
          </div>
          <div>
            <p className="t-label mb-1.5 text-muted">Topics</p>
            {p.topics.length ? (
              <ul className="space-y-1">
                {p.topics.map((t) => (
                  <li key={t.name} className="flex justify-between gap-2">
                    <span className="truncate">{t.name}</span>
                    <span className="num text-muted">{fmt(t.total)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted">No topic yet.</p>
            )}
          </div>
          <div>
            <p className="t-label mb-1.5 text-muted">Share of voice</p>
            {p.brands.length ? (
              <ul className="space-y-1">
                {p.brands.map((b) => (
                  <li key={b.brandId} className="flex justify-between gap-2">
                    <BrandName name={b.name} own={b.isOwn} />
                    <span className="num text-muted">{fmtPct(b.sov)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted">No brand named.</p>
            )}
          </div>
          <button type="button" onClick={onOpen} className="text-left text-xs font-semibold text-ink underline sm:col-span-3">
            See the {fmt(p.total)} mentions from {p.name}
          </button>
        </div>
      )}
    </li>
  );
}

/** Province → area table. Saving replaces the placeholder grouping with the client's own. */
function AreaGroupsEditor({ projectId, options, onSaved }: { projectId: number; options: LocationOptions; onSaved: () => void }) {
  const initial = Object.fromEntries(
    options.provinces.map((p) => [p, Object.entries(options.areaGroups).find(([, list]) => list.includes(p))?.[0] ?? ""]),
  );
  const [areaOf, setAreaOf] = useState<Record<string, string>>(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const names = [...new Set(Object.values(areaOf).filter(Boolean))].sort();

  async function save(groups: Record<string, string[]> | null) {
    setBusy(true);
    setErr(null);
    try {
      await apiSend(`/api/projects/${projectId}/locations/area-groups`, "PUT", { groups });
      onSaved();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }
  const grouped = () => {
    const g: Record<string, string[]> = {};
    for (const [p, a] of Object.entries(areaOf)) if (a.trim()) (g[a.trim()] ??= []).push(p);
    return g;
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Type or pick the area each province belongs to. Provinces left empty show as Unassigned. Area names can&apos;t contain commas.
      </p>
      <datalist id="area-names">
        {names.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <ul className="divide-y divide-line">
        {options.provinces.map((p) => (
          <li key={p} className="grid grid-cols-[1fr_1fr] items-center gap-3 py-1.5 text-sm">
            <span>{p}</span>
            <input
              list="area-names"
              value={areaOf[p] ?? ""}
              aria-label={`Area of ${p}`}
              onChange={(e) => setAreaOf({ ...areaOf, [p]: e.target.value.replace(/,/g, " ") })}
              className={`${inputBase} min-h-9 w-full py-1`}
            />
          </li>
        ))}
      </ul>
      {err && (
        <p role="alert" className="text-sm text-neg">
          {err}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => void save(grouped())} className={btnPrimary}>
          {busy ? "Saving…" : "Save areas"}
        </button>
        {!options.isDefault && (
          <button type="button" disabled={busy} onClick={() => void save(null)} className={btnQuiet}>
            Back to the default grouping
          </button>
        )}
      </div>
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
  const router = useRouter();
  const { filters, setFilters } = useFilters();
  const { can } = useAccess(projectId);
  const { data, error, mutate } = useSWR<Areas>(`/api/projects/${projectId}/analytics/areas?${filterQuery(filters)}`, fetcher, {
    keepPreviousData: true,
  });
  const { data: options, mutate: mutateOptions } = useLocationOptions(projectId);
  const [compare, setCompare] = useState<RankCompare>("wow");
  const ranking = useRanking(projectId, filters, "province", compare, 1);
  const [editing, setEditing] = useState(false);
  const closeEditor = useCallback(() => setEditing(false), []);
  const isAdmin = can("settings.manage");

  const mentionsWith = (patch: (q: URLSearchParams) => void) => {
    const q = new URLSearchParams(window.location.search);
    patch(q);
    router.push(`/projects/${projectId}/mentions?${q.toString()}`);
  };
  const maxProvince = Math.max(1, ...(data?.provinces.map((p) => p.total) ?? [1]));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Areas"
        detail={
          data
            ? `${fmtPeriod(data.period)}. ${fmt(data.located)} of ${fmt(data.total)} mentions (${fmtPct(data.locatedShare)}) have a location.`
            : undefined
        }
        actions={
          isAdmin ? (
            <span className="flex flex-wrap items-center gap-2">
              <DetectButton
                projectId={projectId}
                onDone={() => {
                  void mutate();
                  void ranking.mutate();
                }}
              />
              <button type="button" onClick={() => setEditing(true)} className={`${btnQuiet} min-h-9 px-3 text-xs`}>
                Edit area groups
              </button>
            </span>
          ) : undefined
        }
      />

      {options?.isDefault && (
        <Notice>
          Areas use a placeholder grouping of the 38 provinces until the client&apos;s area master is set.
          {isAdmin ? " Use Edit area groups to enter it." : ""}
        </Notice>
      )}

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
              <button type="button" onClick={() => setFilters({ location: "unknown", areas: [], provinces: [] })} className="font-semibold text-ink underline">
                Filter to mentions without a location
              </button>
              . Analysts can set the area of a post from its card on the Mentions page.
            </p>
          </Panel>

          <Panel title="By area" aside={<SentimentLegend />}>
            {data.areas.every((a) => !a.total) ? (
              <p className="text-sm text-muted">No mentions with a location in this period.</p>
            ) : (
              <div className="-mx-4 overflow-x-auto px-4 md:-mx-5 md:px-5">
                <table className="w-full min-w-[40rem] text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs text-muted">
                      <th className="py-2 pr-3 font-semibold">Area</th>
                      <th className="px-3 py-2 font-semibold">Sentiment</th>
                      <th className="px-3 py-2 text-right font-semibold">Mentions</th>
                      <th className="px-3 py-2 text-right font-semibold">Share</th>
                      <th className="px-3 py-2 text-right font-semibold">Change</th>
                      <th className="px-3 py-2 text-right font-semibold">Net</th>
                      <th className="py-2 pl-3 font-semibold">Top provinces</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.areas.map((a) => (
                      <tr key={a.name} className="border-b border-line last:border-0">
                        <td className="py-2.5 pr-3 font-semibold">
                          <button
                            type="button"
                            onClick={() => setFilters({ areas: [a.name], provinces: [], location: undefined })}
                            className="text-left hover:underline"
                            title={`Filter the dashboard to ${a.name}`}
                          >
                            {a.name}
                          </button>
                        </td>
                        <td className="w-32 px-3 py-2.5">{a.total ? <SentimentBar counts={a} height="h-2" /> : null}</td>
                        <td className="num px-3 py-2.5 text-right font-semibold">{fmt(a.total)}</td>
                        <td className="num px-3 py-2.5 text-right text-muted">{fmtPct(a.share)}</td>
                        <td className="num px-3 py-2.5 text-right">{a.total || a.previousTotal ? <Change value={a.change} /> : "–"}</td>
                        <td className={`num px-3 py-2.5 text-right ${tone(a.netSentiment)}`}>{a.total ? fmtSigned(a.netSentiment) : "–"}</td>
                        <td className="max-w-[16rem] truncate py-2.5 pl-3 text-xs text-muted">
                          {a.topProvinces.map((p) => `${p.name} ${fmt(p.total)}`).join(", ") || "–"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <div className="grid gap-5 xl:grid-cols-[3fr_2fr]">
            <Panel title="Provinces" aside="Open one for cities, topics and share of voice">
              {data.provinces.length === 0 ? (
                <p className="text-sm text-muted">No mentions with a location in this period.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {data.provinces.map((p) => (
                    <ProvinceRow key={p.name} p={p} max={maxProvince} onOpen={() => mentionsWith((q) => q.append("prov", p.name))} />
                  ))}
                </ul>
              )}
            </Panel>
            <Panel title="Province ranking" aside={<CompareControl value={compare} onChange={setCompare} />}>
              <RankingTable data={ranking.data} error={ranking.error} limit={10} />
              <Link href={`/projects/${projectId}/rankings`} className="mt-3 inline-block text-xs font-semibold text-ink underline">
                All rankings
              </Link>
            </Panel>
          </div>
        </>
      )}

      <Sheet open={editing} onClose={closeEditor} title="Area groups">
        {options ? (
          <AreaGroupsEditor
            projectId={projectId}
            options={options}
            onSaved={() => {
              setEditing(false);
              void mutateOptions();
              void mutate();
              void ranking.mutate();
            }}
          />
        ) : (
          <Skeleton className="h-64" />
        )}
      </Sheet>
    </div>
  );
}
