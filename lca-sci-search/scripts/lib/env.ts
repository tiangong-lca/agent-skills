import { lstat, readFile } from "node:fs/promises";
import path from "node:path";

export const ALLOWED_SCI_ENV_KEYS = new Set([
  "TIANGONG_SCI_APIKEY",
  "TIANGONG_AI_APIKEY",
  "TIANGONG_SCI_SEARCH_URL",
  "TIANGONG_RESEARCH_API_BASE_URL",
  "TIANGONG_AI_SEARCH_API_BASE_URL",
  "TIANGONG_AI_API_BASE_URL",
  "TIANGONG_REGION",
  "TIANGONG_RESEARCH_TIMEOUT",
]);

const SECRET_KEY_RE =
  /(^|[_-])(access[_-]?token|api[_-]?key|apikey|auth|authorization|cookie|credential|password|secret|session|token)([_-]|$)/i;

export class SciPolicyError extends Error {
  readonly code: string;
  readonly exitCode: number;

  constructor(message: string, code: string, exitCode = 2) {
    super(message);
    this.name = "SciPolicyError";
    this.code = code;
    this.exitCode = exitCode;
  }
}

/**
 * Recursively reject embedded secret/credential keys inside request JSON payloads.
 */
export function assertNoEmbeddedSecrets(value: unknown, trail = "$"): void {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      assertNoEmbeddedSecrets(value[i], `${trail}[${i}]`);
    }
    return;
  }
  if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (SECRET_KEY_RE.test(key)) {
        throw new SciPolicyError(
          `Credentials are not accepted in JSON payloads (disallowed key at ${trail}.${key}); use owner environment variables or a chmod-600 --env-file.`,
          "EMBEDDED_CREDENTIAL_REJECTED",
          2,
        );
      }
      assertNoEmbeddedSecrets(child, `${trail}.${key}`);
    }
  }
}

/**
 * Load whitelisted Tiangong SCI env vars from an owner-only regular non-symlink dotenv file.
 * Existing process environment variables always take precedence.
 */
export async function loadOwnerEnvFile(
  envFilePath: string,
  baseEnv: NodeJS.ProcessEnv = process.env,
): Promise<{ env: NodeJS.ProcessEnv; loadedKeys: string[]; secretValues: string[] }> {
  const resolved = path.resolve(envFilePath);
  let st;
  try {
    st = await lstat(resolved);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      throw new SciPolicyError(`env_file does not exist: ${resolved}`, "ENV_FILE_MISSING", 2);
    }
    throw err;
  }

  if (st.isSymbolicLink() || !st.isFile()) {
    throw new SciPolicyError(
      `env_file must be a regular non-symlink file: ${resolved}`,
      "ENV_FILE_INVALID_TYPE",
      2,
    );
  }

  if (process.platform !== "win32" && (st.mode & 0o077) !== 0) {
    throw new SciPolicyError(
      `env_file must have owner-only permissions (chmod 600): ${resolved}`,
      "ENV_FILE_INSECURE_PERMISSIONS",
      2,
    );
  }

  const raw = await readFile(resolved, "utf8");
  const merged: NodeJS.ProcessEnv = { ...baseEnv };
  const loadedKeys: string[] = [];
  const secretValues: string[] = [];

  for (const rawLine of raw.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const withoutExport = trimmed.startsWith("export ") ? trimmed.slice(7).trim() : trimmed;
    const eqIdx = withoutExport.indexOf("=");
    if (eqIdx <= 0) continue;

    const key = withoutExport.slice(0, eqIdx).trim();
    if (!ALLOWED_SCI_ENV_KEYS.has(key)) continue;

    let val = withoutExport.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
      (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
    ) {
      val = val.slice(1, -1);
    }

    if (key.includes("APIKEY") && val) {
      secretValues.push(val);
    }

    if (!merged[key]) {
      merged[key] = val;
      loadedKeys.push(key);
    }
  }

  return { env: merged, loadedKeys, secretValues };
}

export function collectConfiguredSecrets(
  env: NodeJS.ProcessEnv,
  extra: string[] = [],
): string[] {
  const secrets = new Set<string>(extra);
  for (const key of ["TIANGONG_SCI_APIKEY", "TIANGONG_AI_APIKEY"]) {
    const v = env[key];
    if (v && v.trim().length >= 4) secrets.add(v.trim());
  }
  return Array.from(secrets).filter((s) => s.length >= 4);
}

export function redactSecrets(text: string, secrets: string[]): string {
  let out = text;
  for (const s of secrets) {
    if (!s) continue;
    out = out.split(s).join("****");
  }
  return out;
}
