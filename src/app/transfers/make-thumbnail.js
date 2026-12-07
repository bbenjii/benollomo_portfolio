import {maxThumbnailBytes} from "@/utils/transfer-preview.mjs";
import {openPdf} from "./open-pdf";

const maxEdge = 1024;

function dimensions(width, height) {
    const scale = Math.min(1, maxEdge / Math.max(width, height));
    return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}

function hasVisibleFrame(media) {
    const sample = document.createElement("canvas");
    sample.width = 32;
    sample.height = 18;
    const ctx = sample.getContext("2d", {willReadFrequently: true});
    ctx.drawImage(media, 0, 0, sample.width, sample.height);
    const {data} = ctx.getImageData(0, 0, sample.width, sample.height);
    let lit = 0;
    for (let i = 0; i < data.length; i += 4) {
        if (Math.max(data[i], data[i + 1], data[i + 2]) > 24) lit++;
    }
    return lit >= sample.width * sample.height * 0.02;
}

export async function usableVideoPoster(url) {
    const image = new Image();
    image.src = url;
    await image.decode();
    return hasVisibleFrame(image);
}

async function videoFrame(video, url, signal) {
    function waitFor(event, start) {
        signal.throwIfAborted();
        return new Promise((resolve, reject) => {
            video["on" + event] = resolve;
            video.onerror = () => reject(new Error("Video frame unavailable"));
            start();
        });
    }
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    await waitFor("loadeddata", () => { video.src = url; });
    if (hasVisibleFrame(video)) return true;

    // Look near the start first, then farther into a long black leader.
    const later = [0.25, 0.5, 0.9].map(fraction => fraction * video.duration).filter(time => Number.isFinite(time) && time > 10);
    for (const time of [0.05, 0.15, 0.35, 0.75, 1.5, 3, 6, 10, ...later]) {
        if (time >= video.duration) break;
        await waitFor("seeked", () => { video.currentTime = time; });
        if (hasVisibleFrame(video)) return true;
    }
    return false;
}

export async function makeThumbnail(file, type, signal = AbortSignal.timeout(10000)) {
    if (!type || (!type.startsWith("video/") && file.size > 16 * 1024 ** 2)) return null;
    const canvas = document.createElement("canvas");
    let cleanup;
    let onAbort;

    async function render() {
        if (type === "application/pdf") {
            const lifetime = new AbortController();
            cleanup = () => lifetime.abort();
            const pdf = await openPdf(file, lifetime.signal);
            const page = await pdf.getPage(1);
            const original = page.getViewport({scale: 1});
            const viewport = page.getViewport({scale: maxEdge / Math.max(original.width, original.height)});
            canvas.width = Math.ceil(viewport.width);
            canvas.height = Math.ceil(viewport.height);
            await page.render({canvas, viewport}).promise;
        } else {
            const video = type.startsWith("video/");
            const media = document.createElement(video ? "video" : "img");
            const url = URL.createObjectURL(file);
            cleanup = () => {
                media.removeAttribute("src");
                if (video) media.load();
                URL.revokeObjectURL(url);
            };
            if (video) {
                if (!await videoFrame(media, url, signal)) return null;
            } else {
                media.src = url;
                await media.decode();
            }
            const width = video ? media.videoWidth : media.naturalWidth;
            const height = video ? media.videoHeight : media.naturalHeight;
            if (!width || !height || width * height > 48_000_000) return null;
            [canvas.width, canvas.height] = dimensions(width, height);
            const context = canvas.getContext("2d");
            context.fillStyle = "white";
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.drawImage(media, 0, 0, canvas.width, canvas.height);
        }
        signal.throwIfAborted();
        const jpeg = canvas.toDataURL("image/jpeg", 0.75);
        return jpeg.length <= 23 + 4 * Math.ceil(maxThumbnailBytes / 3) ? jpeg : null;
    }

    try {
        signal.throwIfAborted();
        const aborted = new Promise((_, reject) => {
            onAbort = () => reject(signal.reason);
            signal.addEventListener("abort", onAbort, {once: true});
        });
        return await Promise.race([render(), aborted]);
    } finally {
        signal.removeEventListener("abort", onAbort);
        cleanup?.();
    }
}
