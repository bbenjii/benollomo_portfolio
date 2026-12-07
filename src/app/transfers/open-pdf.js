// PDF.js and its matching worker load as native ES modules only for PDF previews.
export async function openPdf(blob, signal) {
    const moduleUrl = new URL("pdfjs-dist/build/pdf.min.mjs", import.meta.url).href;
    const pdfjs = await import(/* webpackIgnore: true */ moduleUrl);
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).href;
    const data = await blob.arrayBuffer();
    signal.throwIfAborted();
    const task = pdfjs.getDocument({data, isEvalSupported: false, maxImageSize: 16_000_000});
    const destroy = () => task.destroy().catch(() => {});
    signal.addEventListener("abort", destroy, {once: true});
    try {
        return await task.promise;
    } catch (error) {
        signal.removeEventListener("abort", destroy);
        destroy();
        throw error;
    }
}
