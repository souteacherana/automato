import { scheduleEmailsForCard } from "@/lib/planner";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Agenda (ou corrige) os 2 emails de uma live que já está criada no YouTube.
export async function POST(request: Request) {
  try {
    const b = await request.json().catch(() => null);
    const cardId = typeof b?.cardId === "string" ? b.cardId : "";
    if (!/^[0-9a-f]{24}$/i.test(cardId)) return Response.json({ error: "card inválido" }, { status: 400 });
    return Response.json(await scheduleEmailsForCard(cardId));
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
