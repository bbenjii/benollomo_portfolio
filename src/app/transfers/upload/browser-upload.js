import {previewType} from "@/utils/transfer-preview.mjs";
import {makeThumbnail} from "../make-thumbnail";

export async function uploadRequest(key, action, fields = {}) {
    const response = await fetch("/api/transfers", {
        method: "POST",
        headers: {"Content-Type": "application/json", Authorization: "Bearer " + key},
        body: JSON.stringify({action, ...fields}),
    });
    const data = await response.json();
    if (!response.ok) {
        const error = new Error(data.error || "Upload request failed.");
        error.status = response.status;
        throw error;
    }
    return data;
}

function putPart(url, blob, progress) {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", url);
        xhr.upload.onprogress = event => progress(event.loaded);
        xhr.onerror = () => reject(new Error("Connection interrupted while uploading."));
        xhr.onload = () => {
            const etag = xhr.getResponseHeader("ETag");
            if (xhr.status >= 200 && xhr.status < 300 && etag) resolve(etag);
            else reject(new Error("Storage could not confirm the uploaded part."));
        };
        xhr.send(blob);
    });
}

async function retry(operation) {
    for (let attempt = 0; ; attempt++) {
        try {
            return await operation();
        } catch (error) {
            if (attempt >= 2 || (error.status >= 400 && error.status < 500 && error.status !== 429)) throw error;
            await new Promise(resolve => setTimeout(resolve, 500 * 2 ** attempt));
        }
    }
}

export async function uploadFile(key, file, days, progress) {
    const {id, uploadId, partSize} = await uploadRequest(key, "start", {name: file.name, size: file.size, days});
    const session = {id, uploadId};
    const preview = makeThumbnail(file, previewType(file.name)).catch(() => null);
    try {
        const count = Math.max(1, Math.ceil(file.size / partSize));
        const etags = [];
        for (let index = 0; index < count; index++) {
            const offset = index * partSize;
            const part = file.slice(offset, offset + partSize);
            const etag = await retry(async () => {
                const {url} = await uploadRequest(key, "part", {...session, number: index + 1});
                return putPart(url, part, loaded => progress(offset + loaded));
            });
            etags.push(etag);
            progress(offset + part.size);
        }
        const thumbnail = (await preview)?.split(",")[1];
        await retry(() => uploadRequest(key, "complete", {...session, etags, size: file.size, thumbnail}));
        return new URL("/transfers/" + id, window.location.origin).href;
    } catch (error) {
        // The bucket also cleans up partial uploads if the tab or network disappears.
        await uploadRequest(key, "abort", session).catch(() => {});
        throw error;
    }
}
