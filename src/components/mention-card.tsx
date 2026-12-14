"use client";

import { useRef, useState } from "react";
import { Popover, useMedia } from "@/components/overlay";
import { btnPrimary, btnQuiet, inputBase, SentimentChip } from "@/components/ui";
import { apiSend } from "@/lib/api";
import { CHANNEL_LABEL, fmt, fmtCompact, fmtDateTime, titleCase, webUrl } from "@/lib/format";
import { useAccess } from "@/lib/permissions";
import { brandColor, useLocationOptions, useProjectId } from "@/lib/project";
import type { Mention, MentionLocation } from "@/lib/types";

const SOURCE_LABEL = { hasc: "from Zanroo", text: "named in the post", manual: "set by hand" } as const;

/** Where the post is from, and (for analysts) a way to set or correct it. */
function LocationTag({ mentionId, initial }: { mentionId: number; initial: MentionLocation | null }) {
  const projectId = useProjectId();
  const { can } = useAccess(projectId);
  const [loc, setLoc] = useState(initial);
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  const editable = can("locations.tag");
  const where = loc?.area ? titleCase(loc.area) : loc?.region ? titleCase(loc.region) : null;
  const label = loc?.province || loc?.region ? [loc?.city, where ?? loc?.province].filter(Boolean).join(", ") : "No location";
  const title = loc?.source ? `Location ${SOURCE_LABEL[loc.source]}` : "No location found";
  const tag = (
    <>
      <svg aria-hidden viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="1.4">
        <path d="M6 11s3.5-3.2 3.5-6A3.5 3.5 0 0 0 2.5 5c0 2.8 3.5 6 3.5 6Z" />
        <circle cx="6" cy="5" r="1.2" />
      </svg>
      {label}
    </>
  );
  if (!editable)
    return loc?.province || loc?.region ? (
      <span title={title} className="inline-flex items-center gap-1">
        {tag}
      </span>
    ) : null;
  return (
    <>
      <button
        ref={anchor}
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={`${title}. Change the area`}
        aria-label={`Area: ${label}. Change`}
        className={`inline-flex min-h-6 items-center gap-1 rounded-md px-1 hover:bg-surface hover:text-ink ${loc?.province || loc?.region ? "" : "text-muted/80"}`}
      >
        {tag}
      </button>
      {open && (
        <Popover open={open} onClose={() => setOpen(false)} anchor={anchor} label="Set area">
          <LocationForm
            projectId={projectId}
            mentionId={mentionId}
            current={loc}
            onSaved={(l) => {
              setLoc(l);
              setOpen(false);
            }}
          />
        </Popover>
      )}
    </>
  );
}

function LocationForm({
  projectId,
  mentionId,
  current,
  onSaved,
}: {
  projectId: number;
  mentionId: number;
  current: MentionLocation | null;
  onSaved: (l: MentionLocation | null) => void;
}) {
  const { data } = useLocationOptions(projectId);
  const [area, setArea] = useState(current?.area ?? "");
  const [city, setCity] = useState(current?.city ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const save = async (body: { area: string | null; city?: string | null }) => {
    setBusy(true);
    setErr(null);
    try {
      const r = await apiSend<MentionLocation & { id: number }>(`/api/projects/${projectId}/mentions/${mentionId}/location`, "PATCH", body);
      onSaved(r.province || r.region ? { province: r.province, city: r.city, region: r.region, area: r.area, source: r.source } : null);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };
  const province = data?.areas.find((a) => a.name === area)?.province;
  return (
    <form
      className="w-72 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (area) void save({ area, city: city.trim() || null });
      }}
    >
      <p className="text-sm font-semibold">Area of this post</p>
      <label className="block text-xs">
        <span className="mb-1 block text-muted">Indosat area</span>
        <select value={area} onChange={(e) => setArea(e.target.value)} className={`${inputBase} w-full`} data-autofocus>
          <option value="">Choose an area</option>
          {data?.regions.map((r) => (
            <optgroup key={r.name} label={titleCase(r.name)}>
              {data.areas
                .filter((a) => a.region === r.name)
                .map((a) => (
                  <option key={a.name} value={a.name}>
                    {titleCase(a.name)}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </label>
      <label className="block text-xs">
        <span className="mb-1 block text-muted">City or regency (optional)</span>
        <input value={city} onChange={(e) => setCity(e.target.value)} list={`cities-${mentionId}`} maxLength={80} className={`${inputBase} w-full`} />
        <datalist id={`cities-${mentionId}`}>
          {(province ? (data?.cities[province] ?? []) : []).map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </label>
      {err && (
        <p role="alert" className="text-xs text-neg">
          {err}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy || !area} className={`${btnPrimary} min-h-9 px-4`}>
          {busy ? "Saving…" : "Save"}
        </button>
        {current?.source === "manual" && (
          <button type="button" disabled={busy} onClick={() => void save({ area: null })} className={`${btnQuiet} min-h-9 px-3`}>
            Use automatic
          </button>
        )}
      </div>
      <p className="t-caption text-muted">
        {current?.source === "manual"
          ? "Set by hand. Automatic uses Zanroo's location or a place named in the post."
          : "A location set by hand is kept when data is uploaded again."}
      </p>
    </form>
  );
}

const POST_TYPE: Record<string, string> = {
  Commented: "Comment",
  Posted: "Post",
  Tweeted: "Tweet",
  Quoted: "Quote",
  Shared: "Share",
};

/** Characters before "Show more": phones clamp to 3 lines so a scroll shows several mentions, not one. */
const LONG = { phone: 140, desktop: 320 };

/** "liputan6.com" from a link, for news and blog mentions that have no author. */
function siteOf(url: string | null) {
  try {
    return url ? new URL(url).hostname.replace(/^www\./, "") : null;
  } catch {
    return null;
  }
}

/** YouTube thumbnails can be derived from the link; other channels only have what the export gives. */
function youtubeThumb(url: string | null) {
  if (!url) return null;
  const m = url.match(/(?:v=|youtu\.be\/|\/shorts\/|\/embed\/)([\w-]{11})/);
  return m ? `https://i.ytimg.com/vi/${m[1]}/hqdefault.jpg` : null;
}

function initials(name: string) {
  return (
    name
      .replace(/^@/, "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => Array.from(w)[0]!.toUpperCase()) // Array.from keeps emoji / styled letters whole
      .join("") || "?"
  );
}

/** Image from a social CDN: links can expire, so a broken one just disappears. */
function Thumb({ src, href, className }: { src: string; href: string | null; className: string }) {
  const [ok, setOk] = useState(true);
  if (!ok) return null;
  const img = (
    // eslint-disable-next-line @next/next/no-img-element -- remote CDN thumbnails, size unknown
    <img
      src={src}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setOk(false)}
      className={`${className} shrink-0 rounded-lg bg-surface object-cover`}
    />
  );
  return href ? (
    <a href={href} target="_blank" rel="noreferrer noopener" aria-label="Open original post" className="shrink-0">
      {img}
    </a>
  ) : (
    img
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  if (!value) return null;
  return (
    <span className="num">
      <span className="font-semibold text-ink">{fmtCompact(value)}</span> {label}
    </span>
  );
}

export function MentionCard({ m }: { m: Mention }) {
  const [expanded, setExpanded] = useState(false);
  const handle = m.authorHandle?.replace(/^@/, "") || null; // YouTube handles already start with @
  const desktop = useMedia("(min-width: 768px)");
  const name = m.authorName ?? (handle ? `@${handle}` : (siteOf(webUrl(m.url)) ?? "Unknown author"));
  const showHandle = handle && m.authorName && m.authorName.replace(/^@/, "") !== handle;
  const isComment = m.postType === "Commented";
  const url = webUrl(m.url);
  const userLink = webUrl(m.preview.userLink);
  const image = m.preview.images[0] ?? youtubeThumb(m.url);
  const text = m.content ?? "";
  const long = text.length > (desktop ? LONG.desktop : LONG.phone);
  const hasParent = isComment && (m.title || m.preview.where);

  return (
    <article className="glass rounded-[18px] p-4 md:p-5">
      <header className="flex items-start gap-3">
        <span
          aria-hidden
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface text-xs font-bold text-muted md:h-10 md:w-10"
        >
          {initials(name)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
            {userLink ? (
              <a href={userLink} target="_blank" rel="noreferrer noopener" className="font-semibold hover:underline">
                {name}
              </a>
            ) : (
              <span className="font-semibold">{name}</span>
            )}
            {showHandle && <span className="truncate text-muted">@{handle}</span>}
            {m.authorVerified && <span className="text-xs font-semibold text-ink">Verified</span>}
            {m.authorFollowers ? <span className="text-xs text-muted">{fmtCompact(m.authorFollowers)} followers</span> : null}
          </p>
          <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted">
            <span>
              {CHANNEL_LABEL[m.channel]}
              {m.isGroup ? " group" : ""} {(POST_TYPE[m.postType ?? ""] ?? m.postType ?? "mention").toLowerCase()}
              {m.isGroup && m.preview.where && !hasParent ? (
                <>
                  {" "}
                  in <span className="font-semibold text-ink">{m.preview.where}</span>
                </>
              ) : null}
            </span>
            <time dateTime={m.publishedAt}>{fmtDateTime(m.publishedAt)}</time>
            {url && (
              <a href={url} target="_blank" rel="noreferrer noopener" className="font-semibold text-ink hover:underline">
                Open post
              </a>
            )}
          </p>
        </div>
        <SentimentChip s={m.sentimentLabel} />
      </header>

      {hasParent ? (
        // A comment: show the post it replies to, like the source tool does.
        <div className="mt-3 flex gap-3 rounded-[10px] bg-surface p-3">
          {image && <Thumb src={image} href={url} className="h-20 w-20" />}
          <div className="min-w-0 text-sm">
            <p className="text-xs text-muted">
              Reply to a post
              {m.preview.where ? (
                m.isGroup ? (
                  <span>
                    {" "}
                    in the group <span className="font-semibold text-ink">{m.preview.where}</span>
                  </span>
                ) : (
                  <span className="font-semibold text-ink"> by {/^[^@\s]+$/.test(m.preview.where) ? "@" : ""}{m.preview.where}</span>
                )
              ) : null}
            </p>
            {m.title && <p className="mt-1 line-clamp-3 break-words leading-relaxed">{m.title}</p>}
          </div>
        </div>
      ) : (
        m.title &&
        m.title !== m.content && <h3 className="mt-3 line-clamp-2 font-semibold leading-snug md:mt-4 md:line-clamp-none">{m.title}</h3>
      )}

      <div className={`mt-3 flex gap-4 ${hasParent ? "" : "items-start"}`}>
        <div className="min-w-0 flex-1">
          <p
            className={`max-w-[72ch] whitespace-pre-line break-words text-[0.95rem] leading-relaxed ${long && !expanded ? "line-clamp-3 md:line-clamp-6" : ""}`}
          >
            {text || <span className="text-muted">No text (for example a sticker-only comment).</span>}
          </p>
          {long && (
            <button onClick={() => setExpanded((v) => !v)} className="-ml-1 mt-0.5 min-h-10 px-1 text-xs font-semibold text-ink hover:underline md:min-h-0">
              {expanded ? "Show less" : "Show more"}
            </button>
          )}
        </div>
        {!hasParent && image && <Thumb src={image} href={url} className="h-16 w-16 sm:h-28 sm:w-28" />}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
        <Metric label="likes" value={m.likes} />
        <Metric label="comments" value={m.comments} />
        <Metric label="shares" value={m.shares} />
        <Metric label="views" value={m.views} />
        <Metric label="saves" value={m.preview.bookmarks} />
        <span className="num">
          <span className="font-semibold text-ink">{fmt(m.engagements)}</span> engagement
        </span>
        <Metric label="reach" value={m.reach} />
        <LocationTag mentionId={m.id} initial={m.location ?? null} />
        {m.categories?.length > 0 && (
          <span className="flex flex-wrap gap-1.5" aria-label="Topics">
            {m.categories.map((c) => (
              <span key={c.id} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-ink/80 ring-1 ring-line ring-inset">
                <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: brandColor(c, c.id) }} />
                {c.name}
              </span>
            ))}
          </span>
        )}
        {m.brands.length > 0 && (
          <span className="ml-auto flex flex-wrap gap-1.5">
            {m.brands.map((b) => (
              <span key={b.id} className={b.isOwn ? "mark font-semibold text-ink" : "rounded-md bg-surface px-1.5 py-0.5 text-ink/80"}>
                {b.name}
              </span>
            ))}
          </span>
        )}
      </div>
    </article>
  );
}
