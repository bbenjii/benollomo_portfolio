import {test} from "node:test";
import assert from "node:assert/strict";
import {S3Client} from "@aws-sdk/client-s3";
import {getSentTransfer, listSentTransfers, recordTransferActivity} from "../src/utils/transfer-history.mjs";

const week = "7-" + "a".repeat(22);
const month = "30-" + "b".repeat(22);
const missing = status => Object.assign(new Error("S3 response"), {$metadata: {httpStatusCode: status}});

function mockBucket(context) {
    const records = new Map();
    const original = new Map();
    let version = 0;
    context.mock.method(S3Client.prototype, "send", async command => {
        const {Key, Prefix, ContinuationToken, Body, IfMatch, IfNoneMatch} = command.input;
        switch (command.constructor.name) {
            case "ListObjectsV2Command": {
                const keys = [...records.keys(), ...original.keys()].filter(k => k.startsWith(Prefix)).sort();
                const index = Number(ContinuationToken || 0);
                return {Contents: keys.slice(index, index + 1).map(Key => ({Key})),
                    NextContinuationToken: index + 1 < keys.length ? String(index + 1) : undefined};
            }
            case "GetObjectCommand": {
                const record = records.get(Key);
                if (!record) throw missing(404);
                return {ETag: record.etag, Body: {transformToString: async () => record.body}};
            }
            case "HeadObjectCommand":
                if (!original.has(Key)) throw missing(404);
                return original.get(Key);
            case "PutObjectCommand": {
                const previous = records.get(Key);
                if ((IfNoneMatch && previous) || (IfMatch && IfMatch !== previous?.etag)) throw missing(412);
                const etag = '"' + ++version + '"';
                records.set(Key, {body: Body, etag});
                return {ETag: etag};
            }
            default: throw new Error("Unexpected command " + command.constructor.name);
        }
    });
    function add(id, filename, age = 0) {
        original.set(id.replace("-", "d/"), {Metadata: {filename: encodeURIComponent(filename)}, ContentLength: 17,
            LastModified: new Date(Date.now() - age * 86400000)});
    }
    return {original, records, add};
}

test("backfills paginated legacy originals, ignores covers, and retains expired history after cleanup", async context => {
    const {original, records, add} = mockBucket(context);
    add(week, "old clip.mp4", 8);
    add(month, "Présentation.pdf", 1);
    original.set(week.replace("-", "d/") + ".preview.jpg", {});
    let entries = await listSentTransfers();
    assert.deepEqual(entries.map(row => row.name), ["Présentation.pdf", "old clip.mp4"]);
    assert.ok(entries[1].expiresAt < Date.now());
    assert.equal(entries[0].size, 17);
    assert.equal(records.size, 2);
    original.clear();
    assert.deepEqual(await listSentTransfers(), entries);
    assert.deepEqual(await getSentTransfer(week), entries[1]);
    await recordTransferActivity(week, "downloads");
    assert.equal((await getSentTransfer(week)).downloads, 0);
    assert.equal(await getSentTransfer("../private"), null);
    assert.equal(await getSentTransfer([week]), null);
});

test("first access and concurrent increments preserve both counts across repeat imports", async context => {
    const {records, add} = mockBucket(context);
    add(week, "match.mp4");
    await Promise.all([recordTransferActivity(week, "previews"), recordTransferActivity(week, "downloads"),
        recordTransferActivity(week, "downloads"), listSentTransfers()]);
    const [entry] = await listSentTransfers();
    assert.equal(records.size, 1);
    assert.equal(entry.downloads, 2);
    assert.equal(entry.previews, 1);
    assert.deepEqual(await getSentTransfer(week), entry);
    assert.equal(await getSentTransfer(month), null);
});
