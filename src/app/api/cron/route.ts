import { env } from "@/lib/env";
import { autoSchedule } from "@/lib/planner";

export const maxDuration = 300;

// Chamado pela Vercel Cron (vercel.json). Só agenda se AUTO_SCHEDULE=true.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "não autorizado" }, { status: 401 });
  }
  if (env().AUTO_SCHEDULE !== "true") return Response.json({ ok: true, msg: "modo automático desligado (AUTO_SCHEDULE)" });
  try {
    const r = await autoSchedule();
    console.log("[cron]", JSON.stringify(r));
    return Response.json({ ok: r.errors.length === 0, ...r }, { status: r.errors.length ? 500 : 200 });
  } catch (e) {
    console.error("[cron]", e);
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
