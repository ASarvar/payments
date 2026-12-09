import { prisma } from "@/lib/prisma";
import { projectConfigured, readOnly } from "@/lib/projectDb";
import pkg from "../../../../package.json";

export const dynamic = "force-dynamic";

type Status = "ok" | "degraded" | "down";
type Component = { status: Status; latencyMs?: number; error?: string };

const startedAt = Date.now();
const PROBE_TIMEOUT_MS = 3000;

function errorCode(e: unknown): string {
  if (e instanceof Error && e.message === "timeout") return "timeout";
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : "error";
}

async function probe(fn: () => Promise<unknown>): Promise<Component> {
  const t0 = performance.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      fn(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), PROBE_TIMEOUT_MS);
      }),
    ]);
    return { status: "ok", latencyMs: Math.round(performance.now() - t0) };
  } catch (e) {
    return { status: "down", error: errorCode(e) };
  } finally {
    clearTimeout(timer);
  }
}

export async function GET() {
  const [db, project] = await Promise.all([
    probe(() => prisma.$queryRaw`SELECT 1`),
    projectConfigured()
      ? probe(() => readOnly((tx) => tx.$queryRaw`SELECT 1`))
      : Promise.resolve<Component>({ status: "down", error: "not_configured" }),
  ]);
  const checks = { db, project };

  const statuses = Object.values(checks).map((c) => c.status);
  const status: Status = statuses.includes("down") ? "down" : statuses.includes("degraded") ? "degraded" : "ok";

  return Response.json(
    {
      status,
      version: process.env.APP_VERSION ?? pkg.version,
      uptimeSec: Math.round((Date.now() - startedAt) / 1000),
      checks,
    },
    { status: status === "down" ? 503 : 200, headers: { "Cache-Control": "no-store" } },
  );
}
