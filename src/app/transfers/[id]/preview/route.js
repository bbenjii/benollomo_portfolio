import {getTransferPreview} from "@/utils/transfers.mjs";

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
