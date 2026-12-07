import {downloadLifetime, getTransfer} from "@/utils/transfers.mjs";
import FilePreview from "./file-preview";

export const dynamic = "force-dynamic";

export default async function TransferPage({params}) {
    const {id} = await params;
    const transfer = await getTransfer(id);
    if (!transfer || !downloadLifetime(transfer.expiresAt)) {
        return <section>
            <h1 className="text-2xl tracking-tight">Transfer unavailable</h1>
            <p className="mt-3 text-gray-400">This link has expired or the file is unavailable. Ask the sender for a new link.</p>
        </section>;
    }

    const expires = new Date(transfer.expiresAt);
    const zone = {timeZone: "America/Toronto"};
    return <FilePreview key={id} id={id} name={transfer.name} size={transfer.size} defaultOpen
                        expiresAt={expires.toISOString()}
                        expiryDate={expires.toLocaleDateString("en-CA", {...zone, month: "short", day: "numeric", year: "numeric"})}
                        expiryTime={expires.toLocaleTimeString("en-CA", {...zone, hour: "numeric", minute: "2-digit", timeZoneName: "short"})}/>;
}
