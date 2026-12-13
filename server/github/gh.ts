import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { assertBudget, prepareGraphqlArgs, recordRateLimit } from "./rate-limit";
import { errorMessage } from "../../shared/error-message";

const execFileAsync = promisify(execFile);

/** gh search caps out well under this; the ceiling only guards a runaway page. */
export const MAX_OUTPUT_BYTES = 8 * 1024 * 1024;

export function describeGhFailure(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") {
    return "GitHub CLI (gh) is not installed or not on the daemon's PATH.";
  }
  const stderr = extractStderr(error);
  if (stderr.includes("gh auth login") || stderr.toLowerCase().includes("authentication")) {
    return "GitHub CLI is not authenticated. Run `gh auth login` on the daemon machine.";
  }
  if (stderr !== "") return stderr;
  return errorMessage(error);
}

/**
 * `execFile`'s rejection carries `stderr` typed as `unknown`: narrowing it to
 * the two shapes Node actually produces (a string, or a `Buffer` when no
 * encoding was requested) is what lets this stringify it safely, rather than
 * risking `[object Object]` from calling `String()` on whatever shape a
 * different failure happened to carry.
 */
function extractStderr(error: unknown): string {
  if (typeof error !== "object" || error === null || !("stderr" in error)) return "";
  const { stderr } = error;
  if (typeof stderr === "string") return stderr.trim();
  if (Buffer.isBuffer(stderr)) return stderr.toString("utf8").trim();
  return "";
}

/** The `data` object of a parsed `gh api graphql` response body, if this call's stdout was one to parse. */
function peekRateLimitData(stdout: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(stdout);
    const data = (parsed as { data?: unknown }).data;
    return typeof data === "object" && data !== null ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** `execFile`'s promisified rejection carries the process's stdout here, same as its stderr. */
function readErrorStdout(error: unknown): string {
  if (typeof error !== "object" || error === null) return "";
  const { stdout }: { stdout?: unknown } = error;
  return typeof stdout === "string" ? stdout : "";
}

/**
 * What a `gh` process printed, and why it failed if it did. `failure` is the
 * rejection `execFile` threw for a non-zero exit, kept rather than thrown so a
 * caller that can use a partial answer (see `ghGraphqlRaw`) still has its body.
 */
export interface GhRun {
  stdout: string;
  failure: unknown;
}

/**
 * The one way this plugin starts `gh`. A GraphQL call (`api graphql`) is
 * refused when the last known budget is under the floor, has the `rateLimit`
 * sibling added to its query, and remembers the budget GitHub reports back,
 * whether the process then succeeded or exited non-zero with a body. Anything
 * else runs as given.
 *
 * Never throws for a non-zero exit: `failure` says so. Callers that want a
 * plain error use `gh`.
 */
export async function runGh(args: readonly string[]): Promise<GhRun> {
  const graphql = args[0] === "api" && args[1] === "graphql";
  if (graphql) assertBudget();
  let run: GhRun;
  try {
    const { stdout } = await execFileAsync("gh", graphql ? prepareGraphqlArgs(args) : [...args], {
      maxBuffer: MAX_OUTPUT_BYTES,
    });
    run = { stdout, failure: null };
  } catch (error) {
    run = { stdout: readErrorStdout(error), failure: error };
  }
  if (graphql) recordRateLimit(peekRateLimitData(run.stdout));
  return run;
}

export async function gh(args: readonly string[]): Promise<string> {
  const { stdout, failure } = await runGh(args);
  if (failure !== null) throw new Error(describeGhFailure(failure));
  return stdout;
}

/**
 * `@me` resolves differently per search type and is opaque in the UI, so every
 * query runs against a concrete login instead.
 */
export async function resolveViewerLogin(): Promise<string> {
  const raw = await gh(["api", "graphql", "-f", "query={ viewer { login } }"]);
  const parsed: unknown = JSON.parse(raw);
  const login = (parsed as { data?: { viewer?: { login?: unknown } } }).data?.viewer?.login;
  if (typeof login !== "string" || login === "") {
    throw new Error("GitHub did not return a login for the authenticated account.");
  }
  return login;
}
