import {getDownloadUrl} from "@/utils/transfers.mjs";

export const dynamic = "force-dynamic";

export async function GET(request, {params}) {
    const {id} = await params;
    const url = await getDownloadUrl(id, {play: new URL(request.url).searchParams.get("play") === "1"});
    const headers = {"Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer"};
    if (!url) return new Response("This transfer has expired or is unavailable.", {status: 410, headers});
    return new Response(null, {status: 302, headers: {...headers, Location: url}});
}
