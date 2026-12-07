"use client";

import Link from "next/link";
import {useParams} from "next/navigation";
import {ArrowLeft, Download} from "lucide-react";
import FilePreview from "../../../[id]/file-preview";
import {fileSize} from "../../../file-size";
import {CopyLink, dateTime, HistoryError, useHistory} from "../history-ui";
import styles from "../../owner.module.css";

export default function SentDetailPage() {
    const {id} = useParams();
    return <Details key={id} id={id}/>;
}

function Details({id}) {
    const {data: entry, error, now, refresh} = useHistory(id);
    if (error) return <HistoryError error={error} refresh={refresh}/>;
    if (!entry) return <p role="status">Loading transfer…</p>;
    const expired = entry.expiresAt <= now;
    const expires = new Date(entry.expiresAt);
    return <article className={styles.page}>
        <Link href="/transfers/sent" className={styles.back}><ArrowLeft size={15}/> Sent transfers</Link>
        <header className={styles.detailHeading}>
            <h1>{entry.name}</h1>
            <p className={styles.meta}><span>{fileSize(entry.size)}</span><span>Sent {dateTime.format(entry.createdAt)}</span></p>
        </header>
        {!expired && <div className={styles.share}>
            <CopyLink id={id} showUrl/>
            <a className={styles.action} href={`/transfers/${id}/download`}><Download size={16}/> Download</a>
        </div>}
        <dl className={styles.facts}>
            <div><dt>{expired ? "Expired" : "Expires"}</dt><dd className={expired ? styles.expired : undefined}>
                <time dateTime={expires.toISOString()}>{dateTime.format(expires)}</time></dd></div>
            <div><dt>Download requests</dt><dd>{entry.downloads}</dd></div>
            <div><dt>Preview opens</dt><dd>{entry.previews}</dd></div>
        </dl>
        <p className={styles.caption}>Activity tracked since {dateTime.format(entry.trackedFrom)}.</p>
        {expired ? <p className={styles.notice}>This transfer has expired. <Link href="/transfers/upload">Upload it again</Link> to share a new link.</p>
            : <FilePreview id={id} name={entry.name} size={entry.size} expiresAt={expires.toISOString()}
                expiryDate={expires.toLocaleDateString("en-CA", {timeZone: "America/Toronto", dateStyle: "medium"})}
                expiryTime={expires.toLocaleTimeString("en-CA", {timeZone: "America/Toronto", hour: "numeric", minute: "2-digit", timeZoneName: "short"})}
                showHeader={false} onPreviewRecorded={refresh}/>}
    </article>;
}
