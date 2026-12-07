import {getTransfer, downloadLifetime} from "@/utils/transfers.mjs";
import {fileSize} from "../file-size";

export const dynamic = "force-dynamic";

export default async function TransferPage({params}) {
    const {id} = await params;
    const transfer = await getTransfer(id);
    if (!transfer || !downloadLifetime(transfer.expiresAt)) {
        return <>
            <h1 className="text-2xl">Transfer unavailable</h1>
            <p className="mt-3 text-gray-400">This link has expired or the file is unavailable.</p>
        </>;
    }
    const expires = new Date(transfer.expiresAt);
    return <>
        <h1 className="break-all text-2xl tracking-tight">{transfer.name}</h1>
        <p className="mt-3 text-gray-400">
            {fileSize(transfer.size)} · Expires <time dateTime={expires.toISOString()}>{expires.toLocaleString("en-CA", {
                dateStyle: "medium", timeStyle: "short", timeZone: "America/Toronto",
            })} (Toronto)</time>
        </p>
        <a className="mt-7 inline-block rounded bg-sky-300 px-5 py-2 font-medium text-black"
           href={`/transfers/${id}/download`}>Download file</a>
    </>;
}
