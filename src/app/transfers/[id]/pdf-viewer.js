"use client";

import {useEffect, useRef, useState} from "react";
import {ChevronLeft, ChevronRight, RotateCcw, ZoomIn, ZoomOut} from "lucide-react";
import gallery from "@/components/photography-gallery.module.css";
import styles from "./viewer.module.css";

export function PdfPage({pdf, number, edge, thumbnail = false}) {
    const host = useRef(null);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        const container = host.current;
        let active = true;
        let render;
        async function draw() {
            const page = await pdf.getPage(number);
            if (!active) return;
            const bounds = page.getViewport({scale: 1});
            const viewport = page.getViewport({scale: edge / Math.max(bounds.width, bounds.height)});
            const canvas = document.createElement("canvas");
            canvas.width = Math.ceil(viewport.width);
            canvas.height = Math.ceil(viewport.height);
            render = page.render({canvas, viewport});
            await render.promise;
            if (active) container.replaceChildren(canvas);
        }
        setFailed(false);
        draw().catch(() => { if (active) setFailed(true); });
        return () => {
            active = false;
            render?.cancel();
            container.replaceChildren();
        };
    }, [pdf, number, edge]);
    return <div ref={host} role={thumbnail ? undefined : "img"} aria-hidden={thumbnail || undefined}
                aria-label={thumbnail ? undefined : `Preview of page ${number}`}>
        {failed && !thumbnail && <p>This page could not be displayed.</p>}
    </div>;
}

export function PageStrip({pdf, page, onPage}) {
    const first = Math.max(1, Math.min(page - 2, pdf.numPages - 4));
    const nearby = Array.from({length: Math.min(pdf.numPages, 5)}, (_, index) => first + index);
    return <nav aria-label="PDF pages" className={`${gallery.strip} ${styles.pages}`}>
        {nearby.map(number => <button type="button" key={number} aria-label={`Show page ${number}`}
            className={`${gallery.thumbnail} ${styles.thumb}`} aria-current={number === page ? "page" : undefined}
            onClick={() => onPage(number)}>
            <PdfPage pdf={pdf} number={number} edge={128} thumbnail/>
            <span>{number}</span>
        </button>)}
    </nav>;
}

export default function PdfViewer({pdf, page, onPage}) {
    const [zoom, setZoom] = useState(100);
    return <section className={gallery.stage} aria-label="File preview">
        <div key={page} className={styles.scroll} tabIndex={0} aria-label="Document preview" role="region">
            <div className={styles.sheet} style={{"--scale": zoom / 100}}>
                <PdfPage pdf={pdf} number={page} edge={Math.min(2600, 16 * zoom)}/>
            </div>
        </div>
        {pdf.numPages > 1 && <>
            <button type="button" className={`${gallery.control} ${gallery.previous}`} aria-label="Previous page"
                    disabled={page === 1} onClick={() => onPage(page - 1)}><ChevronLeft/></button>
            <button type="button" className={`${gallery.control} ${gallery.next}`} aria-label="Next page"
                    disabled={page === pdf.numPages} onClick={() => onPage(page + 1)}><ChevronRight/></button>
        </>}
        <div className={gallery.zoomControls}>
            <button type="button" className={gallery.control} aria-label="Zoom out" disabled={zoom === 50} onClick={() => setZoom(zoom - 25)}><ZoomOut size={18}/></button>
            <span className={gallery.zoomLabel} aria-live="polite">{zoom}%</span>
            <button type="button" className={gallery.control} aria-label="Zoom in" disabled={zoom === 200} onClick={() => setZoom(zoom + 25)}><ZoomIn size={18}/></button>
            <button type="button" className={gallery.control} aria-label="Reset zoom" onClick={() => setZoom(100)}><RotateCcw size={18}/></button>
        </div>
    </section>;
}
