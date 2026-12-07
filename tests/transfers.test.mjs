import {test} from "node:test";
import assert from "node:assert/strict";
import {S3Client} from "@aws-sdk/client-s3";
import {downloadLifetime, getDownloadUrl, getTransfer, getTransferPreview, startUpload, updateUpload} from "../src/utils/transfers.mjs";

test("signed downloads never extend past the transfer cutoff, including sub-second deadlines", () => {
    const now = Date.UTC(2026, 11, 7);
    assert.equal(downloadLifetime(now + 7 * 86400000, now), 900);
    assert.equal(downloadLifetime(now + 59001, now), 59);
    assert.equal(downloadLifetime(now + 999, now), 0);
    assert.equal(downloadLifetime(now - 1, now), 0);
});

test("rejects invalid retention, transfer keys and multipart requests before accessing storage", async () => {
    const id = "7-" + "a".repeat(22);
    assert.equal(await getDownloadUrl("../other"), null);
    await assert.rejects(startUpload({name: "match.mp4", size: 4_154_161_711, days: 14}), /expiry/);
    await assert.rejects(updateUpload({id: "7-../other", uploadId: "u", action: "abort"}), /Invalid upload/);
    await assert.rejects(updateUpload({id, uploadId: "u", action: "part", number: 10001}), /Invalid part/);
    await assert.rejects(updateUpload({id, uploadId: "u", action: "complete", etags: []}), /completion/);
});

test("an expired transfer cannot issue a download while S3 cleanup is pending", async context => {
    const day = 86400000;
    const created = new Date(Date.now() - 8 * day);
    context.mock.method(S3Client.prototype, "send", async () => ({
        Metadata: {filename: "match%20video.mp4"}, LastModified: created, ContentLength: 4154161711,
    }));
    const token = "a".repeat(22);
    assert.equal(await getDownloadUrl("7-" + token), null);
    const transfer = await getTransfer("30-" + token);
    assert.equal(transfer.name, "match video.mp4");
    assert.equal(transfer.expiresAt, created.getTime() + 30 * day);
});

test("previews follow the original expiry and never fetch large originals", async context => {
    const id = "7-" + "b".repeat(22);
    let name = "match.mp4";
    let size = 4_154_161_711;
    let modified = new Date();
    let hasThumbnail = false;
    const reads = [];
    context.mock.method(S3Client.prototype, "send", async command => {
        if (command.constructor.name === "HeadObjectCommand") {
            return {Metadata: {filename: name}, LastModified: modified, ContentLength: size};
        }
        reads.push(command.input.Key);
        if (!hasThumbnail && command.input.Key.endsWith(".preview.jpg")) {
            throw Object.assign(new Error("NoSuchKey"), {$metadata: {httpStatusCode: 404}});
        }
        return {Body: "bytes"};
    });
    const key = "7d/" + "b".repeat(22);
    assert.equal(await getTransferPreview(id), null);
    assert.deepEqual(reads.splice(0), [key + ".preview.jpg"]);
    hasThumbnail = true;
    assert.deepEqual(await getTransferPreview(id), {body: "bytes", type: "image/jpeg"});
    assert.deepEqual(reads.splice(0), [key + ".preview.jpg"]);
    name = "homework.PDF";
    size = 230460;
    hasThumbnail = false;
    assert.deepEqual(await getTransferPreview(id), {body: "bytes", type: "application/pdf"});
    assert.deepEqual(reads.splice(0), [key]);
    name = "large.pdf";
    size = 8 * 1024 ** 2;
    hasThumbnail = true;
    assert.deepEqual(await getTransferPreview(id), {body: "bytes", type: "image/jpeg"});
    assert.deepEqual(reads.splice(0), [key + ".preview.jpg"]);
    assert.equal(await getDownloadUrl(id, {play: true}), null);
    name = "archive.zip";
    assert.equal(await getTransferPreview(id), null);
    name = "match.mp4";
    modified = new Date(Date.now() - 8 * 86400000);
    assert.equal(await getTransferPreview(id), null);
    assert.equal(await getDownloadUrl(id, {play: true}), null);
    assert.deepEqual(reads, []);
});

test("a thumbnail uses the same lifecycle prefix as the completed upload and is optional", async context => {
    const completed = {id: "30-" + "c".repeat(22), uploadId: "u", action: "complete", etags: ["etag"], size: 16};
    const commands = [];
    context.mock.method(S3Client.prototype, "send", async command => {
        commands.push(command);
        return {};
    });
    await updateUpload({...completed, thumbnail: "invalid"});
    assert.equal(commands.length, 1);
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
    await updateUpload({...completed, thumbnail: jpeg.toString("base64")});
    assert.equal(commands[1].constructor.name, "CompleteMultipartUploadCommand");
    assert.equal(commands[2].constructor.name, "PutObjectCommand");
    assert.equal(commands[2].input.Key, "30d/" + "c".repeat(22) + ".preview.jpg");
    assert.deepEqual(commands[2].input.Body, jpeg);
});

test("a failed thumbnail write leaves the completed transfer available", async context => {
    context.mock.method(console, "error", () => {});
    context.mock.method(S3Client.prototype, "send", async command => {
        if (command.constructor.name === "PutObjectCommand") throw new Error("Storage unavailable");
        return {};
    });
    const result = await updateUpload({
        id: "7-" + "d".repeat(22), uploadId: "u", action: "complete", etags: ["etag"], size: 16,
        thumbnail: Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64"),
    });
    assert.deepEqual(result, {});
});

test("legacy video sampling bounds the payload, retains a trailing MP4 index and respects expiry", async context => {
    const id = "7-" + "e".repeat(22);
    const limit = 4 * 1024 ** 2;
    const size = 40 * limit;
    const head = Buffer.alloc(limit);
    head.writeUInt32BE(size - 12);
    head.write("mdat", 4);
    const tail = Buffer.from([0, 0, 0, 12, 109, 111, 111, 118, 1, 2, 3, 4]);
    let filename = "match.mp4";
    let modified = new Date();
    const reads = [];
    context.mock.method(S3Client.prototype, "send", async command => {
        if (command.constructor.name === "HeadObjectCommand") return {Metadata: {filename}, LastModified: modified, ContentLength: size};
        reads.push(command.input.Range);
        return {Body: {transformToByteArray: async () => reads.length === 1 ? head : tail}};
    });
    const options = {sampleVideo: true};
    const sample = await getTransferPreview(id, options);
    assert.deepEqual(reads.splice(0), [`bytes=0-${limit - 1}`, `bytes=${size - 12}-${size - 1}`]);
    assert.equal(sample.bytes.length, limit);
    assert.equal(sample.bytes.readUInt32BE(0), limit - 12);
    assert.deepEqual(sample.bytes.subarray(-12), tail);
    filename = "file.pdf";
    assert.equal(await getTransferPreview(id, options), null);
    filename = "match.mp4";
    modified = new Date(Date.now() - 8 * 86400000);
    assert.equal(await getTransferPreview(id, options), null);
    assert.deepEqual(reads, []);
});
