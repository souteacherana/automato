import { segmentos } from "@/lib/mailchimp";

export const dynamic = "force-dynamic";

// Segmentos e tags de um público do Mailchimp.
export async function GET(request: Request) {
  const lista = new URL(request.url).searchParams.get("lista") ?? "";
  if (!/^[\w-]{1,40}$/.test(lista)) return Response.json({ error: "lista inválida" }, { status: 400 });
  try {
    return Response.json(await segmentos(lista));
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
