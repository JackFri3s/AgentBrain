import { z } from "zod";
import { type AvailableUpdate, CommitSha } from "../schemas/maintenance.ts";

const Comparison = z.object({
  status: z.enum(["ahead", "behind", "identical", "diverged"]),
  commits: z.array(z.object({ sha: CommitSha, commit: z.object({ message: z.string() }) })),
});
const Commit = z.object({ sha: CommitSha });
const CheckRuns = z.object({
  check_runs: z.array(z.object({ status: z.string(), conclusion: z.string().nullable() })),
});

/** Asks GitHub whether the followed branch has moved past the installed version. */
export async function findUpdate(
  source: { repo: string; branch: string },
  release: string,
): Promise<AvailableUpdate | null> {
  const get = async (path: string): Promise<unknown> => {
    const response = await fetch(`https://api.github.com/repos/${source.repo}/${path}`, {
      headers: { accept: "application/vnd.github+json", "user-agent": "agentbrain" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
    return response.json();
  };

  const { sha } = Commit.parse(await get(`commits/${encodeURIComponent(source.branch)}`));
  if (sha === release) return null;
  const { status, commits } = Comparison.parse(await get(`compare/${release}...${sha}`));
  if (status !== "ahead") return null;

  const { check_runs: runs } = CheckRuns.parse(await get(`commits/${sha}/check-runs`));
  const changes = commits.map((entry) => entry.commit.message.split("\n")[0]!).reverse();
  return { sha, changes, checks: summarize(runs) };
}

function summarize(runs: z.infer<typeof CheckRuns>["check_runs"]): AvailableUpdate["checks"] {
  if (runs.some((run) => run.status === "completed" && run.conclusion !== "success")) return "failed";
  // None yet usually means that they are about to start.
  return runs.length > 0 && runs.every((run) => run.status === "completed") ? "passed" : "running";
}
