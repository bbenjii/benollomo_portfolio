import {GetObjectCommand, ListObjectsV2Command, PutObjectCommand} from "@aws-sdk/client-s3";
import {getTransfer, idPattern, s3} from "./transfers.mjs";

const bucket = () => process.env.TRANSFERS_BUCKET;
const object = id => ({Bucket: bucket(), Key: `history/${id}.json`});
const status = error => error.$metadata?.httpStatusCode;

async function read(id) {
    try {
        const {Body, ETag} = await s3.send(new GetObjectCommand(object(id)));
        return {entry: JSON.parse(await Body.transformToString()), etag: ETag};
    } catch (error) {
        if (status(error) === 404) return null;
        throw error;
    }
}

async function write(entry, condition) {
    const {ETag} = await s3.send(new PutObjectCommand({
        ...object(entry.id), ...condition, ContentType: "application/json", Body: JSON.stringify(entry),
    }));
    return {entry, etag: ETag};
}

async function loadRecord(id) {
    if (typeof id !== "string" || !idPattern.test(id)) return null;
    const saved = await read(id);
    if (saved) return saved;
    const file = await getTransfer(id);
    if (!file) return null;
    const entry = {id, ...file, trackedFrom: Date.now(), downloads: 0, previews: 0};
    try {
        return await write(entry, {IfNoneMatch: "*"});
    } catch (error) {
        // An upload completion, history visit or first download may have created it concurrently.
        if (status(error) !== 412 && status(error) !== 409) throw error;
        const concurrent = await read(id);
        if (!concurrent) throw error;
        return concurrent;
    }
}

export async function getSentTransfer(id) {
    return (await loadRecord(id))?.entry ?? null;
}

export async function listSentTransfers() {
    const ids = new Set();
    // The immutable original object key also identifies uploads made before history existed.
    for (const prefix of ["history/", "7d/", "30d/"]) {
        let token;
        do {
            const page = await s3.send(new ListObjectsV2Command({
                Bucket: bucket(), Prefix: prefix, ContinuationToken: token,
            }));
            for (const {Key} of page.Contents ?? []) {
                const key = Key.slice(prefix.length);
                if (prefix === "history/" && !key.endsWith(".json")) continue;
                const id = prefix === "history/" ? key.slice(0, -5) : prefix.slice(0, -2) + "-" + key;
                if (idPattern.test(id)) ids.add(id);
            }
            token = page.NextContinuationToken;
        } while (token);
    }
    const keys = [...ids];
    const entries = [];
    for (let i = 0; i < keys.length; i += 12) {
        const batch = await Promise.all(keys.slice(i, i + 12).map(getSentTransfer));
        entries.push(...batch.filter(Boolean));
    }
    return entries.sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));
}

export async function recordTransferActivity(id, field) {
    if (field !== "previews" && field !== "downloads") throw new RangeError("Unknown transfer activity.");
    for (let attempt = 0; attempt < 5; attempt++) {
        const saved = await loadRecord(id);
        if (!saved || saved.entry.expiresAt <= Date.now()) return;
        const entry = {...saved.entry, [field]: saved.entry[field] + 1};
        try {
            await write(entry, {IfMatch: saved.etag});
            return;
        } catch (error) {
            if (![409, 412].includes(status(error)) || attempt === 4) throw error;
        }
    }
}
