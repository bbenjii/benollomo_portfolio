"use client";

import {useEffect, useState} from "react";
import {Check, Copy} from "lucide-react";
import {useOwner} from "../owner-context";
import {uploadRequest} from "../../owner-request";
import styles from "../owner.module.css";

const zone = {timeZone: "America/Toronto"};
export const month = new Intl.DateTimeFormat("en-CA", {...zone, month: "long", year: "numeric"});
export const day = new Intl.DateTimeFormat("en-CA", {...zone, month: "short", day: "numeric"});
export const dateTime = new Intl.DateTimeFormat("en-CA", {
    ...zone, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
});

export function useHistory(id) {
    const {key, signOut} = useOwner();
    const [data, setData] = useState(null);
    const [error, setError] = useState("");
    const [revision, setRevision] = useState(0);
    const [now, setNow] = useState(Date.now);

    useEffect(() => {
        let active = true;
        setError("");
        uploadRequest(key, id ? "details" : "sent", id ? {id} : {}).then(result => {
            if (active) {setData(result); setNow(Date.now());}
        }).catch(err => {
            if (!active) return;
            if (err.status === 401) signOut();
            else setError(err.message);
        });
        return () => {active = false;};
    }, [id, key, revision, signOut]);

    useEffect(() => {
        function refresh() {setRevision(value => value + 1);}
        window.addEventListener("focus", refresh);
        return () => window.removeEventListener("focus", refresh);
    }, []);

    useEffect(() => {
        if (!data) return;
        const times = (Array.isArray(data) ? data : [data]).map(entry => entry.expiresAt).filter(time => time > now);
        if (!times.length) return;
        const next = times.reduce((a, b) => Math.min(a, b));
        const timer = setTimeout(() => setNow(Date.now()), Math.min(2147483647, Math.max(1, next - Date.now())));
        return () => clearTimeout(timer);
    }, [now, data]);

    return {data, now, error, refresh: () => setRevision(value => value + 1)};
}

export function HistoryError({error, refresh}) {
    return <div role="alert" className={styles.notice}>{error} <button onClick={refresh}>Retry</button></div>;
}

export function CopyLink({id, showUrl = false}) {
    const [copied, setCopied] = useState(false);
    const [manual, setManual] = useState(false);
    const url = new URL("/transfers/" + id, window.location.origin).href;
    async function copy() {
        try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
        } catch {
            setManual(true);
        }
    }
    return <div className={styles.copyGroup}>
        {(manual || showUrl) && <input aria-label="Share link" readOnly value={url}
            onFocus={event => event.target.select()}/>}
        <button type="button" className={styles.action} onClick={copy}>
            {copied ? <Check size={15}/> : <Copy size={15}/>}<span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
        </button>
        {manual && <span className={styles.muted} role="status">Select the link to copy it.</span>}
    </div>;
}
