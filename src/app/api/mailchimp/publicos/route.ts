import { publicos } from "@/lib/mailchimp";

export const dynamic = "force-dynamic";

// Públicos (listas) do Mailchimp, para escolher no painel. O proxy já exige login.
export async function GET() {
  try {
    return Response.json(await publicos());
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
