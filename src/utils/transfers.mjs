import {randomBytes} from "node:crypto";
import {
    AbortMultipartUploadCommand, CompleteMultipartUploadCommand, CreateMultipartUploadCommand,
    GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client, UploadPartCommand,
} from "@aws-sdk/client-s3";
import {getSignedUrl} from "@aws-sdk/s3-request-presigner";
import {maxOriginalPreviewBytes, maxThumbnailBytes, previewType} from "./transfer-preview.mjs";

export const s3 = new S3Client({
    region: process.env.TRANSFERS_REGION,
    forcePathStyle: Boolean(process.env.AWS_ENDPOINT_URL_S3),
    // The browser supplies the body after signing. It cannot use a checksum of an empty body.
    requestChecksumCalculation: "WHEN_REQUIRED",
});
const day = 86_400_000;
export const idPattern = /^(7|30)-[A-Za-z0-9_-]{22}$/;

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
            createdAt: head.LastModified.getTime(),
            expiresAt: head.LastModified.getTime() + Number(id.split("-")[0]) * day,
        };
    } catch (error) {
        if (error.$metadata?.httpStatusCode === 404) return null;
        throw error;
    }
}

export async function getDownloadUrl(id, {play = false} = {}) {
    const transfer = await getTransfer(id);
    const signingDate = new Date();
    const expiresIn = transfer && downloadLifetime(transfer.expiresAt, signingDate.getTime());
    if (!expiresIn) return null;
    const target = object(id);
    if (play) {
        const type = previewType(transfer.name);
        if (!type?.startsWith("video/")) return null;
        target.ResponseContentType = type;
        target.ResponseContentDisposition = "inline";
    }
    return getSignedUrl(s3, new GetObjectCommand(target), {expiresIn, signingDate});
}

function thumbnailObject(id) {
    const target = object(id);
    return {...target, Key: target.Key + ".preview.jpg"};
}

// In MP4/MOV the index (moov) can follow the media data (mdat). Keep the
// opening samples at their original offsets and move that small footer up.
function trailingVideoIndex(head, size) {
    for (let offset = 0; offset + 8 <= head.length;) {
        const type = head.toString("ascii", offset + 4, offset + 8);
        if (type === "moov") break;
        let length = head.readUInt32BE(offset);
        const extended = length === 1;
        const header = extended ? 16 : 8;
        if (offset + header > head.length) break;
        if (extended) length = Number(head.readBigUInt64BE(offset + 8));
        if (length < header || length > size - offset) break;
        const end = offset + length;
        if (type === "mdat" && end > head.length && end < size) return {offset, end, header};
        offset = end;
    }
    return null;
}

async function videoSample(id, size, type) {
    async function read(start, end) {
        const {Body} = await s3.send(new GetObjectCommand({...object(id), Range: `bytes=${start}-${end}`}));
        return Buffer.from(await Body.transformToByteArray());
    }
    const head = await read(0, Math.min(size, maxOriginalPreviewBytes) - 1);
    if (head.length === size || type === "video/webm") return head;
    const media = trailingVideoIndex(head, size);
    if (!media) return head;
    const keep = head.length - (size - media.end);
    if (keep <= media.offset + media.header) return head;
    const footer = await read(media.end, size - 1);
    const length = keep - media.offset;
    if (media.header === 16) head.writeBigUInt64BE(BigInt(length), media.offset + 8);
    else head.writeUInt32BE(length, media.offset);
    return Buffer.concat([head.subarray(0, keep), footer]);
}

export async function getTransferPreview(id, {sampleVideo = false} = {}) {
    const transfer = await getTransfer(id);
    if (!transfer || !downloadLifetime(transfer.expiresAt)) return null;
    const type = previewType(transfer.name);
    if (!type) return null;
    if (sampleVideo) {
        if (!type.startsWith("video/") || !transfer.size) return null;
        return {bytes: await videoSample(id, transfer.size, type), type};
    }
    if (type === "application/pdf" && transfer.size > 0 && transfer.size <= maxOriginalPreviewBytes) {
        const {Body} = await s3.send(new GetObjectCommand(object(id)));
        return {body: Body, type};
    }
    try {
        const {Body} = await s3.send(new GetObjectCommand(thumbnailObject(id)));
        return {body: Body, type: "image/jpeg"};
    } catch (error) {
        if (error.$metadata?.httpStatusCode !== 404) throw error;
    }
    // Older transfers have only the original. Never fetch a large file just to show a preview.
    if (type.startsWith("video/") || !transfer.size || transfer.size > maxOriginalPreviewBytes) return null;
    const {Body} = await s3.send(new GetObjectCommand(object(id)));
    return {body: Body, type};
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

export async function updateUpload({id, uploadId, action, number, etags, size, thumbnail}) {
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
    if (typeof thumbnail === "string" && thumbnail.length <= 4 * Math.ceil(maxThumbnailBytes / 3)) {
        const body = Buffer.from(thumbnail, "base64");
        if (body.length >= 4 && body.length <= maxThumbnailBytes &&
            body.readUInt16BE(0) === 0xffd8 && body.readUInt16BE(body.length - 2) === 0xffd9) {
            try {
                await s3.send(new PutObjectCommand({...thumbnailObject(id), Body: body, ContentType: "image/jpeg"}));
            } catch (error) {
                console.error("Transfer thumbnail could not be saved", error.name);
            }
        }
    }
    return {};
}
