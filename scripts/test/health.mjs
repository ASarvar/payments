import { get } from "./_lib.mjs";

export const NAME = "Health endpoint";

export default async function run(t) {
  const r = await get("/api/health");
  t.check("sessiyasiz ochiladi (login'ga yo'naltirmaydi)", r.status === 200, String(r.status));
  t.check("Cache-Control: no-store", (r.headers.get("cache-control") ?? "").includes("no-store"));
  const body = await r.json().catch(() => null);
  t.check("status ok", body?.status === "ok", JSON.stringify(body?.checks));
  t.check("db va project tekshiriladi", body?.checks?.db?.status === "ok" && body?.checks?.project?.status === "ok");
  t.check("versiya bor", typeof body?.version === "string" && body.version.length > 0);
  t.check("ulanish satri chiqmaydi", !JSON.stringify(body).includes("postgres"));
}
