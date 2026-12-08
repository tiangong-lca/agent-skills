import { createHash } from "node:crypto";
import type { NormalizedSciHit } from "./types.ts";

const DOI_RE = /\b(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)/i;

const SI_PATTERNS: Array<{ label: string; re: RegExp }> = [
  { label: "supporting_information", re: /\bsupporting\s+information\b/i },
  { label: "supplementary_material", re: /\bsupplementary\s+(?:material|materials|data|file|files|information|table|tables)\b/i },
  { label: "table_s", re: /\b(?:table|tables|fig(?:ure)?\.?)\s+s\d+\b/i },
  { label: "appendix", re: /\b(?:online\s+appendix|appendix\s+[a-z0-9]+)\b/i },
  { label: "figshare", re: /\bfigshare\b/i },
  { label: "zenodo", re: /\bzenodo\b/i },
  { label: "mendeley_data", re: /\bmendeley\s+data\b/i },
];

function cleanDoi(raw: string): string {
  let out = raw.trim();
  while (out.length > 0) {
    const stripped = out.replace(/[.,;\]}>]+$/u, "");
    if (stripped !== out) {
      out = stripped;
      continue;
    }
    if (out.endsWith(")")) {
      const opens = (out.match(/\(/g) ?? []).length;
      const closes = (out.match(/\)/g) ?? []).length;
      if (closes > opens) {
        out = out.slice(0, -1);
        continue;
      }
    }
    break;
  }
  return out;
}

function detectSiCues(text: string): string[] {
  const hits: string[] = [];
  for (const item of SI_PATTERNS) {
    if (item.re.test(text)) {
      hits.push(item.label);
    }
  }
  return hits;
}

function extractRawItems(cliJson: unknown): Record<string, unknown>[] {
  if (!cliJson || typeof cliJson !== "object") return [];
  const root = cliJson as Record<string, unknown>;

  if (Array.isArray(root.responses)) {
    const sciEntry = root.responses.find(
      (r) => r && typeof r === "object" && (r as Record<string, unknown>).source === "sci",
    ) as Record<string, unknown> | undefined;
    if (sciEntry && "response" in sciEntry) {
      return extractRawItems(sciEntry.response);
    }
  }

  if (Array.isArray(cliJson)) {
    return cliJson.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"));
  }

  for (const key of ["data", "results", "records", "matches", "chunks", "items"]) {
    const candidate = root[key];
    if (Array.isArray(candidate)) {
      return candidate.filter(
        (x): x is Record<string, unknown> => Boolean(x && typeof x === "object"),
      );
    }
  }

  return [];
}

function pickString(
  obj: Record<string, unknown>,
  meta: Record<string, unknown> | undefined,
  keys: string[],
): string | null {
  for (const key of keys) {
    const v = obj[key] ?? meta?.[key];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return null;
}

function pickScore(obj: Record<string, unknown>): number | null {
  for (const key of ["score", "similarity", "rank_score", "rerank_score"]) {
    const v = obj[key];
    if (typeof v === "number" && Number.isFinite(v)) return v;
  }
  return null;
}

function parseSourceCitation(rawSource: string): {
  doi: string | null;
  title: string | null;
  journal: string | null;
  authors: string | null;
  date: string | number | null;
  sourceUrl: string | null;
} {
  const trimmed = rawSource.trim();
  let citationLabel = "";
  let sourceUrl: string | null = null;

  const mdMatch = trimmed.match(/^\[([\s\S]+)\]\((https?:\/\/\S+)\)$/);
  if (mdMatch) {
    citationLabel = mdMatch[1]!.trim();
    sourceUrl = mdMatch[2]!.trim();
  } else if (/^https?:\/\//i.test(trimmed)) {
    sourceUrl = trimmed;
  } else {
    citationLabel = trimmed;
  }

  let doi: string | null = null;
  if (sourceUrl) {
    let urlForDoi = sourceUrl;
    try {
      urlForDoi = decodeURIComponent(sourceUrl);
    } catch {
      urlForDoi = sourceUrl;
    }
    const urlDoiMatch = urlForDoi.match(DOI_RE);
    if (urlDoiMatch?.[1]) {
      doi = cleanDoi(urlDoiMatch[1]);
    }
  }
  if (!doi && citationLabel) {
    const labelDoiMatch = citationLabel.match(DOI_RE);
    if (labelDoiMatch?.[1]) {
      doi = cleanDoi(labelDoiMatch[1]);
    }
  }

  let title: string | null = null;
  let journal: string | null = null;
  let authors: string | null = null;
  let date: string | number | null = null;

  if (citationLabel) {
    let rest = citationLabel.replace(/\.+$/u, "").trim();
    const dateMatch = rest.match(/[.,]\s*(\d{4}(?:-\d{2}(?:-\d{2})?)?)\s*$/);
    if (dateMatch?.[1]) {
      date = dateMatch[1];
      rest = rest.slice(0, dateMatch.index).trim().replace(/[.,]+$/u, "").trim();
    }

    const capsJournalMatch = rest.match(
      /^([\s\S]+?),\s+([A-Z][A-Z0-9&\-/:() ]{2,}(?:,\s*[A-Z][A-Z0-9&\-/:() ]+)*)\.\s+([^\n]+)$/,
    );
    if (capsJournalMatch) {
      title = capsJournalMatch[1]!.trim() || null;
      journal = capsJournalMatch[2]!.trim() || null;
      authors = capsJournalMatch[3]!.trim() || null;
    } else {
      const genericMatch = rest.match(/^([\s\S]+?),\s+([^.,\n]{3,})\.\s+([^\n]+)$/);
      if (genericMatch) {
        title = genericMatch[1]!.trim() || null;
        journal = genericMatch[2]!.trim() || null;
        authors = genericMatch[3]!.trim() || null;
      } else if (rest) {
        title = rest;
      }
    }
  }

  return { doi, title, journal, authors, date, sourceUrl };
}

/**
 * Normalize and deduplicate SCI chunk hits across one or more query runs.
 */
export function collectAndNormalizeHits(
  runs: Array<{ query: string; parsed: unknown }>,
): {
  hits: NormalizedSciHit[];
  uniqueDois: string[];
  siCandidateDois: string[];
} {
  const byKey = new Map<string, NormalizedSciHit>();

  for (const run of runs) {
    const items = extractRawItems(run.parsed);
    for (const item of items) {
      const metaRaw =
        item.meta && typeof item.meta === "object"
          ? (item.meta as Record<string, unknown>)
          : item.metadata && typeof item.metadata === "object"
            ? (item.metadata as Record<string, unknown>)
            : undefined;

      const rawSource = pickString(item, metaRaw, ["source", "citation"]);
      const parsedSource = rawSource ? parseSourceCitation(rawSource) : null;

      const text =
        pickString(item, metaRaw, ["content", "text", "chunk", "snippet", "abstract"]) ?? "";
      const title =
        pickString(item, metaRaw, ["title", "paper_title", "document_title"]) ??
        parsedSource?.title ??
        null;
      const journal =
        pickString(item, metaRaw, ["journal", "container_title", "publication"]) ??
        parsedSource?.journal ??
        null;
      const authors =
        pickString(item, metaRaw, ["authors", "author"]) ??
        parsedSource?.authors ??
        null;
      const sourceUrl =
        pickString(item, metaRaw, ["url", "source_url"]) ??
        parsedSource?.sourceUrl ??
        null;

      const dateVal =
        item.date ??
        metaRaw?.date ??
        item.publication_date ??
        metaRaw?.publication_date ??
        item.year ??
        metaRaw?.year ??
        parsedSource?.date ??
        null;
      const date =
        typeof dateVal === "string" || typeof dateVal === "number" ? dateVal : null;

      let doi = pickString(item, metaRaw, ["doi", "DOI"]) ?? parsedSource?.doi ?? null;
      if (!doi && !parsedSource?.sourceUrl) {
        const doiMatch = text.match(DOI_RE);
        if (doiMatch?.[1]) doi = doiMatch[1];
      }
      if (doi) doi = cleanDoi(doi);

      const score = pickScore(item);
      const siCueMatches = detectSiCues(`${title ?? ""}\n${text}`);
      const textHash = createHash("sha256").update(text).digest("hex").slice(0, 16);
      const dedupKey = `${doi ?? title ?? "unknown"}::${textHash}`;

      const existing = byKey.get(dedupKey);
      if (existing) {
        if (!existing.matchedQueries.includes(run.query)) {
          existing.matchedQueries.push(run.query);
        }
        if (score !== null && (existing.score === null || score > existing.score)) {
          existing.score = score;
        }
        continue;
      }

      byKey.set(dedupKey, {
        doi,
        title,
        journal,
        ...(authors ? { authors } : {}),
        date,
        ...(sourceUrl ? { sourceUrl } : {}),
        score,
        text,
        matchedQueries: [run.query],
        siCue: siCueMatches.length > 0,
        siCueMatches,
        ...(metaRaw ? { meta: metaRaw } : {}),
      });
    }
  }

  const hits = Array.from(byKey.values()).sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  const uniqueDois = Array.from(
    new Set(hits.map((h) => h.doi).filter((d): d is string => Boolean(d))),
  );
  const siCandidateDois = Array.from(
    new Set(hits.filter((h) => h.siCue && h.doi).map((h) => h.doi!)),
  );

  return { hits, uniqueDois, siCandidateDois };
}
