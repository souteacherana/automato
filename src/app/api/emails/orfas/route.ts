import { cancelOrphanEmails } from "@/lib/planner";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Cancela os emails agendados para lives que foram apagadas (o servidor recalcula quais são).
export async function POST() {
  try {
    return Response.json(await cancelOrphanEmails(new Date(), true));
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
