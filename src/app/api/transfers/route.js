import {createHash, timingSafeEqual} from "node:crypto";
import {startUpload, updateUpload} from "@/utils/transfers.mjs";

const digest = value => createHash("sha256").update(value).digest();

export async function POST(request) {
    const secret = process.env.TRANSFERS_UPLOAD_KEY;
    const expected = secret ? digest("Bearer " + secret) : Buffer.from(process.env.TRANSFERS_OWNER_DIGEST || "", "hex");
    if (expected.length !== 32 || !process.env.TRANSFERS_BUCKET) {
        return Response.json({error: "Transfers are not configured yet."}, {status: 503});
    }
    const authorization = request.headers.get("authorization") || "";
    if (!timingSafeEqual(digest(authorization), expected)) {
        return Response.json({error: "The upload key is incorrect."}, {status: 401});
    }
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return Response.json({error: "Invalid request."}, {status: 400});
    try {
        if (body.action === "login") return Response.json({ok: true});
        const result = body.action === "start" ? await startUpload(body) : await updateUpload(body);
        return Response.json(result, {headers: {"Cache-Control": "no-store"}});
    } catch (error) {
        if (error instanceof RangeError) return Response.json({error: error.message}, {status: 400});
        console.error("S3 transfer request failed", body.action, error.name, error.$metadata?.requestId);
        // Only the authenticated owner reaches this point, so name the AWS error to make setup problems diagnosable.
        const code = [body.action, error.name].filter(Boolean).join(": ");
        return Response.json({error: `Storage could not finish this request (${code}). Please try again.`}, {status: 502});
    }
}
