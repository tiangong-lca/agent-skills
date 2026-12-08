export interface SciDateRange {
  gte?: number;
  lte?: number;
}

export interface SciQueryPayload {
  query: string;
  filter?: Record<string, string[]>;
  datefilter?: Record<string, SciDateRange>;
  topK?: number;
  extK?: number;
  getMeta?: boolean;
  [key: string]: unknown;
}

export interface SciQuerySpec {
  label?: string;
  query?: string;
  rawPayload?: Record<string, unknown>;
  journals?: string[];
  dateFrom?: string;
  dateTo?: string;
  topK?: number;
  extK?: number;
  getMeta?: boolean;
  filter?: Record<string, string[]>;
  datefilter?: Record<string, SciDateRange>;
}

export interface CliInvocationSpec {
  mode: "explicit-bin" | "explicit-cmd" | "path" | "npx";
  command: string;
  prefixArgs: string[];
  display: string;
}

export interface NormalizedSciHit {
  doi: string | null;
  title: string | null;
  journal: string | null;
  authors?: string | null;
  date: string | number | null;
  sourceUrl?: string | null;
  score: number | null;
  text: string;
  matchedQueries: string[];
  siCue: boolean;
  siCueMatches: string[];
  meta?: Record<string, unknown>;
}

export interface QueryExecutionSummary {
  label: string;
  query: string;
  ok: boolean;
  durationMs: number;
  hitCount: number;
  errorCode?: string;
  error?: string;
  raw?: unknown;
}

export interface LcaSciSearchResult {
  schemaVersion: "lca-sci-search.v1";
  runId: string;
  source: "sci";
  dryRun: boolean;
  cli: {
    mode: CliInvocationSpec["mode"];
    display: string;
  };
  queryCount: number;
  succeededCount: number;
  failedCount: number;
  uniqueDoiCount: number;
  uniqueDois: string[];
  siCandidateDois: string[];
  hits: NormalizedSciHit[];
  queries: QueryExecutionSummary[];
  timingsMs: {
    total: number;
  };
}
