// Response shapes of be-social-listening (see docs/architecture.md in that repo).

export type Channel = "X" | "TIKTOK" | "INSTAGRAM" | "ONLINE_NEWS" | "FACEBOOK" | "YOUTUBE" | "BLOG";
export type Sentiment = "POSITIVE" | "NEUTRAL" | "NEGATIVE";
export type RangePreset = "today" | "7d" | "30d" | "90d" | "365d" | "custom";
export type Voice = "owned" | "earned";
export type PaidFilter = "paid" | "organic";
/** regular = public posts; group = posts in (private) Facebook groups Zanroo monitors. */
export type SourceFilter = "regular" | "group";
export type LocationFilter = "known" | "unknown";
/** Channel key in rankings and the executive matrix: Facebook groups get their own column. */
export type ChannelKey = Channel | "FACEBOOK_GROUP";
export type Interval = "hour" | "day" | "week" | "month" | "quarter" | "year";
export type AccountType = "KOL" | "MEDIA" | "OFFICIAL" | "OTHER";
export type Role = "SUPERADMIN" | "ADMIN" | "ANALYST" | "VIEWER";

export interface User {
  id: number;
  email: string;
  name: string;
  role: Role;
}

/** GET /assistant/credits. Credits reset at 00:00 WIB. */
export interface CreditStatus {
  unlimited: boolean;
  limit: number;
  used: number;
  remaining: number | null;
  resetsAt: string;
  contact: string | null;
}

/** GET /admin/users (superadmin). */
export interface AdminUser {
  id: number;
  email: string;
  name: string;
  role: Role;
  dailyChatCredits: number;
  usedToday: number;
  bonusToday: number;
}

export interface Project {
  id: number;
  name: string;
  slug: string;
  description: string | null;
}

export interface Brand {
  id: number;
  name: string;
  isOwn: boolean;
  color: string | null;
}

export interface Period {
  from: string; // YYYY-MM-DD, WIB
  to: string; // inclusive
}

export interface Counts {
  total: number;
  positive: number;
  neutral: number;
  negative: number;
  netSentiment: number;
}

export interface OwnedEarnedPart {
  total: number;
  engagements: number;
  reach: number;
}

export interface Overview extends Counts {
  period: Period;
  previousPeriod: Period;
  engagements: number;
  reach: number;
  previous: Counts & { engagements: number; reach: number };
  /** % change vs the previous period (null when the previous period was zero); netSentiment in points. */
  growth: {
    total: number | null;
    positive: number | null;
    neutral: number | null;
    negative: number | null;
    engagements: number | null;
    reach: number | null;
    netSentiment: number | null;
  };
  engagementBreakdown: {
    likes: number;
    comments: number;
    shares: number;
    views: number;
    bookmarks: number;
    reactions: { love: number; wow: number; haha: number; sad: number; angry: number; favorites: number };
  };
  ownedEarned: { owned: OwnedEarnedPart; earned: OwnedEarnedPart };
  channels: (Counts & { channel: Channel })[];
}

export interface ChannelStat extends Counts {
  channel: Channel;
  engagements: number;
  reach: number;
  views: number;
  owned: number;
  earned: number;
  engagementPerMention: number;
  share: number;
}
export interface Channels {
  period: Period;
  total: number;
  engagements: number;
  reach: number;
  engagementPerMention: number;
  channels: ChannelStat[];
}

export interface Heatmap {
  period: Period;
  cells: { dow: number; hour: number; total: number; engagements: number }[];
  peak: { dow: number; hour: number; total: number; engagements: number } | null;
}

export interface KeywordStat extends Counts {
  keyword: string;
  engagements: number;
  reach: number;
  share: number;
}
export interface Keywords {
  period: Period;
  mentionsWithKeyword: number;
  keywords: KeywordStat[];
}

export interface ProjectSettings {
  nssIncludeNeutral: boolean;
  showNss: boolean;
}

export interface BrandStat extends Counts {
  brandId: number;
  name: string;
  isOwn: boolean;
  engagements: number;
  reach: number;
  sov: number;
  engagementShare: number;
  reachShare: number;
  ratioToOwn: number | null;
}

export interface Competitors {
  period: Period;
  interval: Interval;
  buckets: string[];
  totalBrandMentions: number;
  /** Own brands as one group, each mention once. sov = own mentions / allMentions (unique mentions naming any brand). */
  own: Counts & { sov: number; allMentions?: number };
  brands: BrandStat[];
  trend: (Counts & { day: string; brandId: number; engagements: number; reach: number })[];
}

export interface Mention {
  id: number;
  externalId: string;
  channel: Channel;
  postType: string | null;
  title: string | null;
  content: string | null;
  url: string | null;
  publishedAt: string;
  authorHandle: string | null;
  authorName: string | null;
  authorFollowers: number | null;
  authorVerified: boolean;
  likes: number;
  shares: number;
  comments: number;
  views: number;
  reach: number;
  engagements: number;
  sentimentLabel: Sentiment;
  tags: string[] | null;
  brands: { id: number; name: string; isOwn: boolean }[];
  categories: { id: number; name: string; color: string | null }[];
  /** Card extras from the export. `where` = account whose post a comment replies to. */
  preview: { where: string | null; images: string[]; userLink: string | null; bookmarks: number };
  /** Posted in a (private) Facebook group; `preview.where` is the group. */
  isGroup: boolean;
  location: MentionLocation | null;
}

export type LocationSource = "hasc" | "text" | "manual";
export interface MentionLocation {
  province: string | null;
  city: string | null;
  region?: string | null;
  area?: string | null;
  source: LocationSource | null;
}

export interface MentionPage {
  period: Period;
  items: Mention[];
  page: number;
  pageSize: number;
  total: number;
}

export type BatchStatus = "PENDING" | "PROCESSING" | "PAUSED" | "COMPLETED" | "COMPLETED_WITH_ERRORS" | "FAILED";

export interface Batch {
  id: number;
  sourceType: "EXCEL_UPLOAD" | "API_PULL" | "API_WEBHOOK";
  fileName: string | null;
  status: BatchStatus;
  processedRows: number;
  insertedRows: number;
  skippedRows: number;
  failedRows: number;
  unmappedKeywords: Record<string, number> | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
  finishedAt: string | null;
}

export interface ChatSession {
  id: string;
  title: string | null;
  updatedAt: string;
}

export interface StoredChatMessage {
  id: number;
  role: "USER" | "ASSISTANT";
  content: string;
  createdAt: string;
}

// ───────── Analysis modules ─────────
export interface TrendDay extends Counts {
  day: string;
  netSentiment: number;
  reach: number;
  engagements: number;
}
export interface Trend {
  period: Period;
  interval: Interval;
  /** One item per bucket; `day` is the bucket key (e.g. "2026-09-24", "2026-09-24 13:00", "2026-09", "2026-Q3"). */
  days: TrendDay[];
}

export interface Influencer extends Counts {
  channel: Channel;
  handle: string;
  name: string | null;
  followers: number;
  verified: boolean;
  userLink: string | null;
  accountType: AccountType;
  /** manual = set by an analyst; zanroo = derived from Zanroo tags and channel. */
  typeSource: "manual" | "zanroo";
  tier: string | null;
  isPaid: boolean | null;
  netSentiment: number;
  reach: number;
  engagements: number;
}
export interface Source extends Counts {
  host: string;
  channel: Channel;
  netSentiment: number;
  reach: number;
  engagements: number;
}
export interface Influencers {
  period: Period;
  authors: Influencer[];
  sources: Source[];
}

export interface Demographics {
  period: Period;
  total: number;
  gender: (Counts & { label: string; netSentiment: number })[];
  located: number;
  provinces: (Counts & { code: string; name: string; netSentiment: number; reach: number })[];
  countries: (Counts & { code: string; netSentiment: number })[];
}

export interface Hashtag extends Counts {
  tag: string;
  netSentiment: number;
  engagements: number;
  reach: number;
  topChannel: Channel | null;
}
export interface Hashtags {
  period: Period;
  mentionsWithHashtag: number;
  uniqueHashtags: number;
  hashtags: Hashtag[];
}

export interface InsightSummary {
  id: number;
  periodFrom: string;
  periodTo: string;
  headline: string;
  model: string | null;
  createdAt: string;
}
export interface Insight {
  id: number;
  period: Period;
  headline: string;
  findings: { title: string; body: string; citations: number[]; refs: number[] }[];
  sources: {
    ref: number;
    id: number;
    url: string | null;
    channel: Channel;
    author: string | null;
    text: string;
    publishedAt: string;
    sentiment: Sentiment;
  }[];
  model: string | null;
  createdAt: string;
}

export interface ReportSettings {
  clientName: string | null;
  recipients: string[];
  monthlyEnabled: boolean;
  monthlyDay: number;
  lastMonthlyReport: string | null;
  emailConfigured: boolean;
}

/** Topic category set up by an admin: Zanroo tags it maps from, and keywords. */
export interface Category {
  id: number;
  name: string;
  color: string | null;
  zanrooTags: string[];
  keywords: string[];
  sortOrder: number;
  mentionCount: number;
}

export interface ZanrooTagSuggestions {
  sampled: number;
  items: { name: string; kind: "tag" | "category" | "keyword"; count: number }[];
}

export interface CategoryPreview {
  total: number;
  samples: { id: number; channel: Channel; content: string | null }[];
}

export interface Topic extends Counts {
  categoryId: number;
  name: string;
  color: string | null;
  netSentiment: number;
  engagements: number;
  share: number;
  previousTotal: number;
  change: number | null;
  days: { day: string; total: number }[];
  brands: (Counts & { brandId: number; name: string; isOwn: boolean; color: string | null; netSentiment: number })[];
}

export interface Topics {
  period: Period;
  total: number;
  categorized: number;
  uncategorized: number;
  topics: Topic[];
}

// ───────── Admin: projects, members, permissions (superadmin) ─────────

/** GET /admin/permissions */
export interface PermissionCatalog {
  permissions: { key: import("./permissions").Permission; group: "Pages" | "Actions"; label: string }[];
  presets: Record<"ANALYST" | "VIEWER", import("./permissions").Permission[]>;
}

/** GET /admin/projects */
export interface AdminProjectRow {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  clientName: string | null;
  createdAt: string;
  _count: { members: number; brands: number };
}

export interface AdminBrand {
  id: number;
  name: string;
  isOwn: boolean;
  color: string | null;
  aliases: string[] | null;
  mentionCount: number;
}

export interface AdminMember {
  id: number;
  name: string;
  email: string;
  role: Role;
  /** false = following the role preset */
  custom: boolean;
  permissions: import("./permissions").Permission[];
}

/** GET /admin/projects/:id */
export interface AdminProject extends Omit<AdminProjectRow, "_count"> {
  mentionCount: number;
  batchCount: number;
  brands: AdminBrand[];
  members: AdminMember[];
}

/** GET /admin/users/access */
export interface AccessUser {
  id: number;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
  projects: { projectId: number; name: string; custom: boolean; permissions: import("./permissions").Permission[] }[];
}

/** GET /admin/projects/:id/keywords: keywords seen in the data and the brands they map to. */
export interface KeywordRow {
  keyword: string; // lowercased match key
  label: string; // as Zanroo sent it
  mentions: number;
  brands: { id: number; name: string }[];
  ignored: boolean;
}


/** POST /categories/suggest-keywords. */
export interface KeywordSuggestions {
  source: "ai" | "frequency";
  model: string | null;
  note: string | null;
  sampled: number;
  sampleBasis: "rule" | "name" | "none";
  suggestions: { keyword: string; reason: string; matches: number; newMatches: number }[];
}

// ───────── Delta ranking ─────────
export type RankDimension = "topic" | "brand" | "circle" | "region" | "area" | "city" | "province" | "channel" | "keyword" | "group";
export type RankCompare = "wow" | "mom" | "yoy";
export type RankStatus = "up" | "down" | "same" | "new" | "out";

export interface RankItem extends Counts {
  key: string;
  label: string;
  countPrev: number;
  rank: number;
  rankPrev: number | null;
  deltaRank: number | null;
  deltaPct: number | null;
  status: RankStatus | null;
}

export interface Ranking {
  dimension: RankDimension;
  compare: RankCompare;
  minMentions: number;
  period: { current: Period; previous: Period };
  total: number;
  previousTotal: number;
  enoughHistory: boolean;
  items: RankItem[];
  dropped: { key: string; label: string; total: number; countPrev: number; rankPrev: number; deltaPct: number; status: "out" }[];
}

// ───────── Areas ─────────
/** One circle, region, area or city of the client's area master. */
export interface AreaNode extends Counts {
  name: string;
  parent: string | null;
  engagements: number;
  share: number;
  previousTotal: number;
  change: number | null;
  brandMentions: number;
  /** brandId -> share of brand mentions (%) */
  sov: Record<string, number>;
  topics: { name: string; total: number }[];
}

export interface Areas {
  period: Period;
  total: number;
  located: number;
  unlocated: number;
  locatedShare: number;
  previousTotal: number;
  sources: { hasc: number; text: number; manual: number; unknown: number };
  brands: { brandId: number; name: string; isOwn: boolean; color: string | null }[];
  circles: AreaNode[];
  regions: AreaNode[];
  areas: AreaNode[];
  cities: AreaNode[];
}

export interface LocationOptions {
  provinces: string[];
  cities: Record<string, string[]>;
  circles: string[];
  regions: { name: string; circle: string }[];
  areas: { name: string; region: string; circle: string; province: string | null; mcs: number }[];
}

export interface GroupInfo {
  name: string;
  total: number;
  lastPost: string;
}

export interface GeoRanking {
  months: number;
  current: string | null;
  previous: string | null;
  comparable: boolean;
  groups: {
    model: string;
    mode: "KNOWLEDGE" | "SEARCH";
    responses: number;
    previousResponses: number;
    brands: {
      name: string;
      isTarget: boolean;
      rank: number;
      rankPrev: number | null;
      deltaRank: number | null;
      recommendationRate: number | null;
      recommendationRatePrev: number | null;
      mentionRate: number | null;
      mentionRatePrev: number | null;
      sov: number | null;
    }[];
  }[];
}

// ───────── Executive summary ─────────
export type Position = "leading" | "near" | "behind";
export type ThreadType = "complaint" | "question" | "discussion" | "praise";

export interface Executive {
  period: Period;
  headline: {
    mentions: number;
    mentionsChange: number | null;
    netSentiment: number;
    netSentimentChange: number | null;
    negativeShare: number;
    engagements: number;
    engagementsChange: number | null;
    ownSov: number;
    ownMentions: number;
    ownNetSentiment: number;
  };
  matrix: {
    channels: { channel: ChannelKey; total: number; measured: boolean }[];
    brands: {
      brandId: number;
      name: string;
      isOwn: boolean;
      total: number;
      cells: { channel: ChannelKey; mentions: number; share: number; netSentiment: number | null; position: Position | null }[];
      leading: number;
      near: number;
      behind: number;
      measured: number;
      groupThreads: number;
    }[];
    nearRatio: number;
    minChannelMentions: number;
  };
  threadTypes: {
    total: number;
    own: number;
    types: { type: ThreadType; total: number; share: number; own: number; ownShare: number }[];
  };
  mainTopics: (Counts & { categoryId: number; name: string; color: string | null })[];
  mostDiscussed: {
    id: number;
    title: string;
    text: string;
    url: string | null;
    channel: ChannelKey;
    where: string | null;
    date: string;
    comments: number;
    engagements: number;
    sentiment: Sentiment;
    type: ThreadType;
    ownBrand: boolean;
    brands: { name: string; isOwn: boolean }[];
  }[];
  areas: { located: number; locatedShare: number; top: { name: string; total: number; netSentiment: number; change: number | null }[] };
  topicByBrand: {
    brands: { brandId: number; name: string; isOwn: boolean; total: number }[];
    topics: { categoryId: number; name: string; total: number; cells: Record<string, { mentions: number; share: number; index: number | null }> }[];
  };
}

export type MomentResult = "won" | "lost" | "absent" | "no-posts" | "no-data";
export interface BigMoments {
  year: number;
  dataFrom: string | null;
  dataTo: string | null;
  moments: {
    key: string;
    name: string;
    from: string;
    to: string;
    result: MomentResult;
    own: { posts: number; engagements: number; share: number; reaction: number | null } | null;
    competitor: { name: string; posts: number; share: number } | null;
    conversation: { total: number; ownSov: number; leader: { name: string; sov: number } | null } | null;
  }[];
}

export interface Prices {
  period: Period;
  postsRead: number;
  offersFound: number;
  rows: {
    quotaGb: number;
    days: number | null;
    mentions: number;
    compared: boolean;
    verdict: "same" | "own-cheaper" | "competitor-cheaper" | null;
    offers: {
      brand: string;
      isOwn: boolean;
      price: number;
      pricePerGb: number;
      source: "owned" | "earned";
      mentionId: number;
      url: string | null;
      date: string;
    }[];
  }[];
}

export type Priority = "high" | "medium" | "low";
export interface ExecutiveBrief {
  id: number;
  period: Period;
  keyMessages: { section: string; title: string; body: string; link: string }[];
  whatHappened: string[];
  whatToDo: string[];
  actions: {
    title: string;
    scope: string;
    body: string;
    priority: Priority;
    owner: string;
    target: string;
    effort: "low" | "medium" | "high";
    citations: number[];
  }[];
  evidence: { id: number; text: string; url: string | null; channel: ChannelKey; date: string; sentiment: Sentiment; author: string | null }[];
  divisions: string[];
  model: string | null;
  createdAt: string;
}
