"use client";

import Link from "next/link";
import {useState} from "react";
import {ArrowDown, ArrowUp, ChevronRight, Search} from "lucide-react";
import {fileSize} from "../../file-size";
import {CopyLink, day, HistoryError, month, useHistory} from "./history-ui";
import styles from "../owner.module.css";

export default function SentPage() {
    const {data, error, now, refresh} = useHistory();
    const [query, setQuery] = useState("");
    const [oldest, setOldest] = useState(false);
    const filtered = (data || []).filter(row => row.name.toLowerCase().includes(query.trim().toLowerCase()));
    if (oldest) filtered.reverse();
    const groups = new Map();
    for (const entry of filtered) {
        const name = month.format(entry.createdAt);
        if (!groups.has(name)) groups.set(name, []);
        groups.get(name).push(entry);
    }

    return <section className={styles.page}>
        <header className={styles.heading}>
            <h1>Sent transfers</h1>
            {data && <span className={styles.muted}>{data.length} {data.length === 1 ? "transfer" : "transfers"}</span>}
        </header>
        <div className={styles.tools}>
            <label className={styles.search}><Search size={17} aria-hidden="true"/>
                <input type="search" aria-label="Search by filename" placeholder="Search by filename"
                    value={query} onChange={event => setQuery(event.target.value)}/>
            </label>
            <button type="button" className={styles.sort} onClick={() => setOldest(!oldest)}>
                {oldest ? <ArrowUp size={16}/> : <ArrowDown size={16}/>} {oldest ? "Oldest first" : "Newest first"}
            </button>
        </div>
        {error ? <HistoryError error={error} refresh={refresh}/> : !data ? <p role="status">Loading transfers…</p>
            : !filtered.length ? <p role="status">{data.length ? "No transfers match your search." : "Your first completed upload will appear here."}</p>
            : [...groups].map(([name, entries]) => <section key={name} className={styles.group}>
                <h2>{name}</h2>
                <ul>{entries.map(entry => {
                    const expired = entry.expiresAt <= now;
                    return <li key={entry.id} className={styles.row}>
                        <Link href={`/transfers/sent/${entry.id}`} className={styles.rowLink}>
                            <span className={styles.fileName}>{entry.name}</span>
                            <span className={styles.meta}>
                                <span>Sent {day.format(entry.createdAt)}</span><span>{fileSize(entry.size)}</span>
                                <span>{entry.downloads ? `${entry.downloads} download request${entry.downloads === 1 ? "" : "s"}` : "No downloads recorded"}</span>
                                <span className={expired ? styles.expired : undefined}>{expired ? "Expired" : "Expires"} {day.format(entry.expiresAt)}</span>
                            </span>
                        </Link>
                        {!expired && <CopyLink id={entry.id}/>}
                        <ChevronRight size={16} aria-hidden="true" className={styles.chevron}/>
                    </li>;
                })}</ul>
            </section>)}
    </section>;
}
