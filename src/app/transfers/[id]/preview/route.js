import {getTransferPreview} from "@/utils/transfers.mjs";
import {recordTransferActivity} from "@/utils/transfer-history.mjs";

export const dynamic = "force-dynamic";

export async function GET(request, {params}) {
    const {id} = await params;
    const headers = {
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Content-Disposition": "attachment",
    };
    const sampleVideo = new URL(request.url).searchParams.get("frame") === "1";
    const preview = await getTransferPreview(id, {sampleVideo});
    if (!preview) return new Response(null, {status: 204, headers});
    return new Response(preview.bytes ?? preview.body.transformToWebStream(), {headers: {...headers, "Content-Type": preview.type}});
}

// Opening the viewer counts. Loading a cover or extracting a frame uses GET.
export async function POST(request, {params}) {
    if (request.headers.get("x-transfer-action") !== "preview") return new Response(null, {status: 400});
    const {id} = await params;
    await recordTransferActivity(id, "previews");
    return new Response(null, {status: 204, headers: {"Cache-Control": "no-store"}});
}
