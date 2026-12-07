"use client";

import {useEffect, useRef, useState} from "react";
import Image from "next/image";
import {Calendar, Clock, Database, Download, Expand, File, Files, Info, Play, Scan, User, X} from "lucide-react";
import PhotographyStage from "@/components/photography-stage";
import gallery from "@/components/photography-gallery.module.css";
import {previewType} from "@/utils/transfer-preview.mjs";
import {fileSize} from "../file-size";
import {makeThumbnail, usableVideoPoster} from "../make-thumbnail";
import {openPdf} from "../open-pdf";
import PdfViewer, {PageStrip, PdfPage} from "./pdf-viewer";
import styles from "./viewer.module.css";

export default function FilePreview({id, name, size, expiresAt, expiryDate, expiryTime, showHeader = true, defaultOpen = false, onPreviewRecorded}) {
    const type = previewType(name);
    const video = type?.startsWith("video/");
    const isPdf = type === "application/pdf";
    const format = name.match(/\.([a-z0-9]{1,12})$/i)?.[1];
    const [preview, setPreview] = useState(null);
    const [playing, setPlaying] = useState(false);
    const [playbackError, setPlaybackError] = useState(false);
    const [videoInfo, setVideoInfo] = useState(null);
    const [open, setOpen] = useState(defaultOpen && Boolean(type));
    const [showInfo, setShowInfo] = useState(false);
    const [page, setPage] = useState(1);
    const dialog = useRef(null);
    const opener = useRef(null);
    const recordedOpen = useRef(false);
    const infoToggle = useRef(null);
    const download = `/transfers/${id}/download`;

    useEffect(() => {
        if (!type) return;
        let active = true;
        let objectUrl;
        const controller = new AbortController();
        const {signal} = controller;
        const timer = setTimeout(() => controller.abort(), 20000);
        async function load() {
            const url = `/transfers/${id}/preview`;
            const response = await fetch(url, {signal});
            if (!response.ok) return {};
            async function recoverFrame() {
                const sample = await fetch(url + "?frame=1", {signal});
                if (!sample.ok || sample.status === 204) return {};
                return {src: await makeThumbnail(await sample.blob(), type, signal)};
            }
            if (response.status === 204) return video ? recoverFrame() : {};
            const blob = await response.blob();
            signal.throwIfAborted();
            if (blob.type === "application/pdf") return {pdf: await openPdf(blob, signal)};
            if (blob.type === "image/jpeg") {
                objectUrl = URL.createObjectURL(blob);
                if (video && !await usableVideoPoster(objectUrl).catch(() => false)) return recoverFrame();
                return {src: objectUrl};
            }
            return {src: await makeThumbnail(blob, type, signal)};
        }
        load().catch(() => ({})).then(result => { if (active) setPreview(result); })
            .finally(() => clearTimeout(timer));
        return () => {
            active = false;
            controller.abort();
            clearTimeout(timer);
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [id, type, video]);

    useEffect(() => {
        if (!open) return;
        const element = dialog.current;
        const openButton = opener.current;
        const overflow = document.body.style.overflow;
        element.showModal();
        document.body.style.overflow = "hidden";
        return () => {
            element.close();
            document.body.style.overflow = overflow;
            openButton?.focus({preventScroll: true});
        };
    }, [open]);

    useEffect(() => {
        if (open && !recordedOpen.current) {
            fetch(`/transfers/${id}/preview`, {method: "POST", headers: {"X-Transfer-Action": "preview"}})
                .then(response => {if (response.ok) onPreviewRecorded?.();}).catch(() => {});
        }
        recordedOpen.current = open;
    }, [id, open, onPreviewRecorded]);

    function closeViewer() {
        setShowInfo(false);
        setPlaying(false);
        setOpen(false);
    }

    function closeInfo() {
        setShowInfo(false);
        infoToggle.current?.focus();
    }

    function showVideoInfo({currentTarget: media}) {
        const seconds = Math.floor(media.duration);
        setVideoInfo({
            dimensions: media.videoWidth && media.videoHeight ? `${media.videoWidth} × ${media.videoHeight}` : null,
            duration: Number.isFinite(seconds) ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : null,
        });
    }

    const pdf = preview?.pdf;
    const showCover = !open && Boolean(pdf || preview?.src);
    const downloadLink = <a href={download} className={`${gallery.textControl} ${styles.download}`} aria-label="Download file">
        <Download size={17} aria-hidden="true"/>Download
    </a>;

    return <>
        {showHeader && <header className={styles.summaryHeader}>
            <div>
                <h1>{name}</h1>
                <p className={styles.summaryMeta}>
                    <span>{fileSize(size)}</span>
                    <span>Expires <time dateTime={expiresAt}>{expiryDate}, {expiryTime}</time></span>
                </p>
            </div>
            {downloadLink}
        </header>}
        <button type="button" ref={opener} aria-label={`Open preview of ${name}`} aria-haspopup="dialog"
            className={showCover ? styles.summaryCover : gallery.textControl}
            data-document={showCover && isPdf ? true : undefined}
            onClick={() => {
                if (showCover) setPage(1);
                setOpen(true);
            }}>
            {showCover && (pdf ? <PdfPage pdf={pdf} number={1} edge={800} thumbnail/>
                : <Image unoptimized src={preview.src} width={1024} height={1024} alt="" onError={() => setPreview({})}/>)}
            <span className={styles.previewLabel}><Expand size={16} aria-hidden="true"/>Open preview</span>
        </button>

        <dialog ref={dialog} autoFocus className={gallery.viewer} aria-label={`File viewer for ${name}`}
            onCancel={event => {
                event.preventDefault();
                if (showInfo && window.matchMedia("(max-width: 768px)").matches) closeInfo();
                else closeViewer();
            }}
            onKeyDown={event => {
                if (!pdf || event.target.tagName === "VIDEO" || event.altKey || event.ctrlKey || event.metaKey) return;
                if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                    event.preventDefault();
                    const step = event.key === "ArrowRight" ? 1 : -1;
                    setPage(current => Math.max(1, Math.min(pdf.numPages, current + step)));
                }
            }}>
            {open && <div className={gallery.viewerContent}>
                <header className={`${gallery.toolbar} ${styles.toolbar}`}>
                    <div className={styles.context}>
                        <span className={gallery.counter} aria-live="polite" aria-atomic="true">
                            {pdf ? <><span className="sr-only">Page </span>{page} / {pdf.numPages}</> : "1 file"}
                        </span>
                        {!showInfo && <span className={styles.title} title={name}>{name}</span>}
                    </div>
                    <div className={gallery.toolbarActions}>
                        {downloadLink}
                        <button type="button" ref={infoToggle} className={gallery.control} aria-label="File information"
                            aria-expanded={showInfo} aria-controls="transfer-information" onClick={() => setShowInfo(value => !value)}>
                            <Info size={20}/>
                        </button>
                        <button type="button" className={gallery.control} aria-label="Close viewer" onClick={closeViewer}><X size={22}/></button>
                    </div>
                </header>
                <div className={`${gallery.viewerBody} ${styles.body}`}>
                    {pdf ? <PdfViewer pdf={pdf} page={page} onPage={setPage}/>
                        : preview?.src && !video ? <PhotographyStage
                            photo={{src: preview.src, thumbnail: preview.src, alt: (isPdf ? "First page of " : "Preview of ") + name}}
                            onImageError={() => setPreview({})}/>
                        : <section className={`${gallery.stage} ${styles.media}`} aria-label="File preview">
                            {playing ? <video controls autoPlay playsInline src={download + "?play=1"} poster={preview?.src}
                                aria-label={name} onLoadedMetadata={showVideoInfo}
                                onError={() => {setPlaying(false); setPlaybackError(true);}}/> : <>
                                {preview?.src && <Image unoptimized src={preview.src} width={1024} height={1024}
                                    alt={"Video still from " + name} onError={() => setPreview({})}/>}
                                {video ? <div className={styles.playOverlay}>
                                    <button type="button" className={gallery.control} aria-label="Play video"
                                        onClick={() => {setPlaybackError(false); setPlaying(true);}}><Play fill="currentColor" size={24}/></button>
                                    {playbackError && <p role="status">Playback failed. Try again or download the video.</p>}
                                </div> : <p role="status">{type && !preview ? "Loading preview…" : "Preview unavailable"}</p>}
                            </>}
                        </section>}
                    {showInfo && <aside id="transfer-information" aria-label="File information" className={gallery.infoPanel}>
                        <div className={gallery.infoHeader}>
                            <h2 title={name} className={styles.infoTitle}>{name}</h2>
                            <button type="button" className={gallery.infoClose} aria-label="Close file information" onClick={closeInfo}><X size={18}/></button>
                        </div>
                        <div className={gallery.infoContent}>
                            <section className={gallery.infoSection}>
                                <h3>Basic information</h3>
                                <dl>
                                    {format && <InfoRow icon={File} label="Format">{format.toUpperCase()}</InfoRow>}
                                    <InfoRow icon={Database} label="File size">{fileSize(size)}</InfoRow>
                                    {pdf && <InfoRow icon={Files} label="Pages">{pdf.numPages}</InfoRow>}
                                    {videoInfo?.dimensions && <InfoRow icon={Scan} label="Dimensions">{videoInfo.dimensions}</InfoRow>}
                                    {videoInfo?.duration && <InfoRow icon={Clock} label="Duration">{videoInfo.duration}</InfoRow>}
                                </dl>
                            </section>
                            <section className={gallery.infoSection}>
                                <h3>Transfer details</h3>
                                <dl>
                                    <InfoRow icon={User} label="Shared by">Ben Ollomo</InfoRow>
                                    <InfoRow icon={Calendar} label="Expires"><time dateTime={expiresAt}>{expiryDate}<br/>{expiryTime}</time></InfoRow>
                                </dl>
                            </section>
                        </div>
                    </aside>}
                </div>
                {pdf?.numPages > 1 && <PageStrip pdf={pdf} page={page} onPage={setPage}/>}
            </div>}
        </dialog>
    </>;
}

function InfoRow({icon: Icon, label, children}) {
    return <div className={gallery.infoRow}>
        <dt className="flex items-start gap-1"><Icon size={16} aria-hidden="true"/>{label}</dt>
        <dd>{children}</dd>
    </div>;
}
