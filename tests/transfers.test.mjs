import {test} from "node:test";
import assert from "node:assert/strict";
import {S3Client} from "@aws-sdk/client-s3";
import {downloadLifetime, getDownloadUrl, getTransfer, startUpload, updateUpload} from "../src/utils/transfers.mjs";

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
