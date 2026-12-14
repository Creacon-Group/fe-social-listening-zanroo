"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CompareControl, RankingTable, useRanking } from "@/components/ranking";
import { Segmented } from "@/components/segmented";
import { PageHeader, Panel } from "@/components/ui";
import { useFilters } from "@/lib/filters";
import { useProjectId } from "@/lib/project";
import type { RankCompare, RankDimension, RankItem } from "@/lib/types";

const DIMENSIONS: { value: RankDimension; label: string; hint: string }[] = [
  { value: "topic", label: "Topics", hint: "Topic categories" },
  { value: "brand", label: "Brands", hint: "Brands by mentions" },
  { value: "region", label: "Regions", hint: "Indosat regions, mentions with a location only" },
  { value: "area", label: "Areas", hint: "Indosat areas, mentions with a location only" },
  { value: "city", label: "Cities", hint: "Mentions that name a city" },
  { value: "channel", label: "Channels", hint: "Facebook groups count as their own channel" },
  { value: "group", label: "Groups", hint: "Private Facebook groups" },
  { value: "keyword", label: "Keywords", hint: "Zanroo keywords, including campaign keywords" },
];

export default function RankingsPage() {
  const projectId = useProjectId();
  const router = useRouter();
  const { filters } = useFilters();
  const [dimension, setDimension] = useState<RankDimension>("topic");
  const [compare, setCompare] = useState<RankCompare>("wow");
  const [min, setMin] = useState(3);
  const { data, error } = useRanking(projectId, filters, dimension, compare, min);
  const hint = DIMENSIONS.find((d) => d.value === dimension)?.hint;

  // Open the mentions behind a row with the same filters plus that item, where the filter exists.
  const pick = (i: RankItem) => {
    const q = new URLSearchParams(window.location.search);
    if (dimension === "topic") q.set("categories", i.key);
    else if (dimension === "region") q.append("region", i.key);
    else if (dimension === "area") q.append("area", i.key);
    else if (dimension === "city") q.append("city", i.key);
    else if (dimension === "keyword") q.append("kw", i.label);
    else if (dimension === "group") q.append("group", i.key);
    else return;
    router.push(`/projects/${projectId}/mentions?${q.toString()}`);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Rankings"
        detail="What moved up and down, week on week, month on month or year on year. Windows end on the last day of the period you picked."
      />
      <Panel
        title={
          <div className="-mx-1 max-w-full overflow-x-auto px-1 py-0.5">
            <Segmented label="Rank by" value={dimension} onChange={setDimension} options={DIMENSIONS.map((d) => ({ value: d.value, label: d.label }))} />
          </div>
        }
        aside={
          <span className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5">
              From
              <select
                value={min}
                onChange={(e) => setMin(Number(e.target.value))}
                className="min-h-8 rounded-lg bg-card px-2 text-xs ring-1 ring-line ring-inset"
                aria-label="Minimum mentions to be ranked"
              >
                {[1, 3, 5, 10, 25].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? "mention" : "mentions"}
                  </option>
                ))}
              </select>
            </label>
            <CompareControl value={compare} onChange={setCompare} />
          </span>
        }
      >
        {hint && <p className="-mt-2 mb-3 text-xs text-muted">{hint}.</p>}
        <RankingTable data={data} error={error} onPick={["topic", "region", "area", "city", "keyword", "group"].includes(dimension) ? pick : undefined} />
        <p className="t-caption mt-4 text-muted">
          WoW: the last 7 days against the 7 before. MoM: this month so far against the same days of last month. YoY: this month so far against the
          same days a year earlier. Ties share a rank (1, 1, 3).
        </p>
      </Panel>
    </div>
  );
}
