"use client";

import {useState} from "react";
import {Upload} from "lucide-react";
import {fileSize} from "../file-size";
import {uploadFile, uploadRequest} from "./browser-upload";

const button = "rounded bg-sky-300 px-5 py-2 font-medium text-black disabled:opacity-50";
const input = "w-full rounded border border-neutral-600 bg-neutral-950 px-3 py-2";

export default function UploadPage() {
    const [key, setKey] = useState("");
    const [signedIn, setSignedIn] = useState(false);
    const [file, setFile] = useState(null);
    const [days, setDays] = useState(7);
    const [busy, setBusy] = useState(false);
    const [loaded, setLoaded] = useState(0);
    const [link, setLink] = useState("");
    const [copied, setCopied] = useState(false);
    const [error, setError] = useState("");

    async function submit(event) {
        event.preventDefault();
        setBusy(true);
        setError("");
        try {
            if (signedIn) {
                setLoaded(0);
                setLink(await uploadFile(key, file, days, setLoaded));
            } else {
                await uploadRequest(key, "login");
                setSignedIn(true);
            }
        } catch (err) {
            setError(err.message);
            if (err.status === 401) setSignedIn(false);
        } finally {
            setBusy(false);
        }
    }

    function selectFile(files) {
        if (busy || !files.length) return;
        setFile(files.length === 1 ? files[0] : null);
        setError(files.length === 1 ? "" : "Choose one file per transfer.");
        setLink("");
        setCopied(false);
    }

    async function copyLink() {
        try {
            await navigator.clipboard.writeText(link);
            setCopied(true);
        } catch {
            setError("Select and copy the link below.");
        }
    }

    return <>
        <h1 className="text-2xl tracking-tight">File transfers</h1>
        <form onSubmit={submit} className="mt-6 space-y-5">
            {!signedIn ? <>
                <label className="block">Owner upload key
                    <input className={input + " mt-2"} type="password" autoComplete="current-password"
                           value={key} onChange={event => setKey(event.target.value)} required/>
                </label>
                <button className={button} disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
            </> : <>
                <label className="relative flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-neutral-600 p-8 text-center hover:border-sky-300 focus-within:ring-2 focus-within:ring-sky-300"
                       onDragOver={event => event.preventDefault()} onDrop={event => {
                           event.preventDefault();
                           selectFile(event.dataTransfer.files);
                       }}>
                    <Upload size={24} aria-hidden="true"/>
                    <span className="break-all">{file ? file.name : "Drop a file here or browse"}</span>
                    {file && <span className="text-sm text-gray-400">{fileSize(file.size)}</span>}
                    <input className="sr-only" type="file" aria-label="Choose a file" disabled={busy}
                           onChange={event => {selectFile(event.target.files); event.target.value = "";}}/>
                </label>
                {!link && <>
                    <label className="block">Link expires after
                        <select className={input + " mt-2"} disabled={busy} value={days}
                                onChange={event => setDays(Number(event.target.value))}>
                            <option value={7}>7 days</option>
                            <option value={30}>30 days</option>
                        </select>
                    </label>
                    <button className={button} disabled={busy || !file}>{busy ? "Uploading…" : "Upload"}</button>
                    {busy && file && <div>
                        <progress className="w-full accent-sky-300" aria-label="Upload progress" max={file.size || 1} value={loaded}/>
                        <p className="text-sm text-gray-400" role="status">{loaded === file.size
                            ? "Finishing upload…" : Math.floor(100 * loaded / file.size) + "% uploaded"}</p>
                    </div>}
                </>}
            </>}
        </form>
        {link && <section className="mt-6 space-y-3">
            <label className="block">Share this link
                <input readOnly className={input + " mt-2"} value={link} onFocus={event => event.target.select()}/>
            </label>
            <button className={button} onClick={copyLink}>{copied ? "Copied" : "Copy link"}</button>
        </section>}
        {error && <p role="alert" className="mt-4 text-red-300">{error}</p>}
    </>;
}
