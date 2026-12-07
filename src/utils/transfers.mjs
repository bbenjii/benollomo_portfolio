import {randomBytes} from "node:crypto";
import {
    AbortMultipartUploadCommand, CompleteMultipartUploadCommand, CreateMultipartUploadCommand,
    GetObjectCommand, HeadObjectCommand, S3Client, UploadPartCommand,
} from "@aws-sdk/client-s3";
import {getSignedUrl} from "@aws-sdk/s3-request-presigner";

const s3 = new S3Client({
    region: process.env.TRANSFERS_REGION,
    forcePathStyle: Boolean(process.env.AWS_ENDPOINT_URL_S3),
    // The browser supplies the body after signing. It cannot use a checksum of an empty body.
    requestChecksumCalculation: "WHEN_REQUIRED",
});
const day = 86_400_000;
const idPattern = /^(7|30)-[A-Za-z0-9_-]{22}$/;

function object(id) {
    if (!idPattern.test(id)) throw new TypeError("Invalid transfer link.");
    return {Bucket: process.env.TRANSFERS_BUCKET, Key: id.replace("-", "d/")};
}

export function downloadLifetime(expiresAt, now = Date.now()) {
    return Math.max(0, Math.min(900, Math.floor((expiresAt - now) / 1000)));
}

export async function getTransfer(id) {
    if (!idPattern.test(id)) return null;
    try {
        const head = await s3.send(new HeadObjectCommand(object(id)));
        return {
            name: decodeURIComponent(head.Metadata.filename),
            size: head.ContentLength,
            expiresAt: head.LastModified.getTime() + Number(id.split("-")[0]) * day,
        };
    } catch (error) {
        if (error.$metadata?.httpStatusCode === 404) return null;
        throw error;
    }
}

export async function getDownloadUrl(id) {
    const transfer = await getTransfer(id);
    const signingDate = new Date();
    const expiresIn = transfer && downloadLifetime(transfer.expiresAt, signingDate.getTime());
    if (!expiresIn) return null;
    return getSignedUrl(s3, new GetObjectCommand(object(id)), {expiresIn, signingDate});
}

export async function startUpload({name, size, days}) {
    if (typeof name !== "string" || !name.trim() || Buffer.byteLength(name) > 255 ||
        !Number.isSafeInteger(size) || size < 0 || ![7, 30].includes(days)) {
        throw new RangeError("Choose a file and a valid expiry.");
    }
    const partSize = Math.max(32 * 1024 ** 2, Math.ceil(size / 10000));
    if (partSize > 5 * 1024 ** 3) throw new RangeError("This file exceeds the S3 multipart limit.");

    const id = days + "-" + randomBytes(16).toString("base64url");
    const filename = encodeURIComponent(name).replace(/['()*]/g, char => "%" + char.charCodeAt(0).toString(16));
    const {UploadId} = await s3.send(new CreateMultipartUploadCommand({
        ...object(id),
        Metadata: {filename},
        ContentType: "application/octet-stream",
        ContentDisposition: "attachment; filename*=UTF-8''" + filename,
    }));
    return {id, uploadId: UploadId, partSize};
}

export async function updateUpload({id, uploadId, action, number, etags, size}) {
    if (!idPattern.test(id) || typeof uploadId !== "string" || !uploadId) {
        throw new RangeError("Invalid upload.");
    }
    const target = {...object(id), UploadId: uploadId};
    if (action === "part") {
        if (!Number.isInteger(number) || number < 1 || number > 10000) throw new RangeError("Invalid part.");
        const url = await getSignedUrl(s3, new UploadPartCommand({...target, PartNumber: number}), {expiresIn: 3600});
        return {url};
    }
    if (action === "abort") {
        await s3.send(new AbortMultipartUploadCommand(target));
        return {};
    }
    if (action !== "complete" || !Array.isArray(etags) || !etags.length || etags.length > 10000 ||
        !etags.every(tag => typeof tag === "string" && tag.length > 0) || !Number.isSafeInteger(size) || size < 0) {
        throw new RangeError("Invalid upload completion.");
    }
    try {
        await s3.send(new CompleteMultipartUploadCommand({
            ...target, MpuObjectSize: size,
            MultipartUpload: {Parts: etags.map((ETag, i) => ({ETag, PartNumber: i + 1}))},
        }));
    } catch (error) {
        // A successful completion may have lost its response before the browser retried.
        if (error.name !== "NoSuchUpload" || (await getTransfer(id))?.size !== size) throw error;
    }
    return {};
}
