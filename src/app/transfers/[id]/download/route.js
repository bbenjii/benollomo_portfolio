import {getDownloadUrl} from "@/utils/transfers.mjs";
import {recordTransferActivity} from "@/utils/transfer-history.mjs";

export const dynamic = "force-dynamic";

export async function GET(request, {params}) {
    const {id} = await params;
    const play = new URL(request.url).searchParams.get("play") === "1";
    const url = await getDownloadUrl(id, {play});
    const headers = {"Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer"};
    if (!url) return new Response("This transfer has expired or is unavailable.", {status: 410, headers});
    if (!play && request.method === "GET") {
        await recordTransferActivity(id, "downloads").catch(error => console.error("Transfer activity write failed", error.name));
    }
    return new Response(null, {status: 302, headers: {...headers, Location: url}});
}
