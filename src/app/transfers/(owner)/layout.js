"use client";

import {useCallback, useState} from "react";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {ArrowRight} from "lucide-react";
import {uploadRequest} from "../owner-request";
import {Owner} from "./owner-context";
import styles from "./owner.module.css";

export default function OwnerLayout({children}) {
    const [key, setKey] = useState("");
    const [signedIn, setSignedIn] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const path = usePathname();
    const sent = path.startsWith("/transfers/sent");

    const signOut = useCallback(() => {
        setSignedIn(false);
        setKey("");
        setError("Sign in again to continue.");
    }, []);

    async function signIn(event) {
        event.preventDefault();
        setBusy(true);
        setError("");
        try {
            await uploadRequest(key, "login");
            setSignedIn(true);
        } catch (err) {
            setError(err.status === 401 ? "Incorrect password. Try again." : err.message);
        } finally {
            setBusy(false);
        }
    }

    if (!signedIn) return <section className="max-w-md">
        <h1 className="text-2xl font-medium leading-tight tracking-tight sm:text-[2rem]">enter the password broski</h1>
        <form onSubmit={signIn} className="mt-6">
            <label htmlFor="upload-password" className="text-sm text-neutral-300">Password</label>
            <div className="mt-2 flex flex-col gap-3 sm:flex-row">
                <input id="upload-password" name="password" type="password" autoComplete="current-password"
                       className="h-11 min-w-0 rounded-lg border border-neutral-600 bg-neutral-950 px-3 focus:border-sky-300 focus:outline-2 focus:outline-sky-300 sm:flex-1"
                       aria-describedby={error ? "upload-error" : undefined}
                       value={key} onChange={event => setKey(event.target.value)} required/>
                <button type="submit" disabled={busy}
                        className="inline-flex h-11 items-center justify-center gap-2 self-start rounded-full bg-neutral-100 px-5 text-sm font-medium text-neutral-900 hover:bg-sky-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 disabled:opacity-50">
                    {busy ? "Signing in…" : "Sign in"} <ArrowRight size={16} aria-hidden="true"/>
                </button>
            </div>
        </form>
        {error && <p id="upload-error" role="alert" className="mt-4 text-red-300">{error}</p>}
    </section>;

    return <Owner.Provider value={{key, signOut}}>
        <nav aria-label="Manage transfers" className={styles.tabs}>
            <Link href="/transfers/upload" aria-current={!sent ? "page" : undefined}>Upload</Link>
            <Link href="/transfers/sent" aria-current={sent ? "location" : undefined}>Sent transfers</Link>
        </nav>
        {children}
    </Owner.Provider>;
}
