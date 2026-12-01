import { configEmails, publicos, salvarConfigEmails, segmentos } from "@/lib/mailchimp";
import { scheduleMissingEmails } from "@/lib/planner";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    return Response.json(await configEmails());
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}

// Salva o público (e o segmento, opcional) que recebe os emails das lives.
export async function POST(request: Request) {
  if (process.env.MAILCHIMP_LIST_ID) {
    return Response.json({ error: "A lista está fixa na Vercel (MAILCHIMP_LIST_ID). Mude por lá." }, { status: 409 });
  }
  try {
    const b = await request.json().catch(() => null);
    const listId = typeof b?.listId === "string" ? b.listId : "";
    const segmentId = b?.segmentId ? Number(b.segmentId) : undefined;
    // Confere no próprio Mailchimp (e pega os nomes de lá, não do navegador).
    const lista = (await publicos()).find((l) => l.id === listId);
    if (!lista) return Response.json({ error: "Público não encontrado no Mailchimp." }, { status: 400 });
    const seg = segmentId ? (await segmentos(listId)).find((s) => s.id === segmentId) : undefined;
    if (segmentId && !seg) return Response.json({ error: "Segmento não encontrado nesse público." }, { status: 400 });
    const config = { listId, listName: lista.nome, ...(seg ? { segmentId: seg.id, segmentName: seg.nome } : {}) };
    await salvarConfigEmails(config);
    // Emails já agendados vão para a lista nova (e as lives sem email ganham os delas).
    const avisos = await scheduleMissingEmails().catch((e) => [(e as Error).message]);
    return Response.json({ ...config, avisos });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
