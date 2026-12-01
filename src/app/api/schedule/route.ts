import { scheduleCard } from "@/lib/planner";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const f = await request.formData();
    const cardId = String(f.get("cardId") ?? "");
    if (!/^[a-f0-9]{24}$/i.test(cardId)) return Response.json({ error: "card inválido" }, { status: 400 });
    const str = (k: string) => (f.has(k) ? String(f.get(k)) : undefined);
    const file = f.get("thumb");
    const thumb = file instanceof File && file.size > 0 ? { bytes: await file.arrayBuffer() } : null;
    const r = await scheduleCard({ cardId, title: str("title"), description: str("description"), startIso: str("startIso"), thumb });
    return Response.json(r);
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
