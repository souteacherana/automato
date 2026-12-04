import { assertChannel, livesSemThumb } from "@/lib/youtube";

export const dynamic = "force-dynamic";

// Lives já transmitidas que ainda estão com a thumb automática do YouTube (o proxy exige login).
export async function GET() {
  try {
    await assertChannel();
    return Response.json(await livesSemThumb(), { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
