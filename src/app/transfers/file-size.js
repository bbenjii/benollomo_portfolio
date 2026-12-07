export function fileSize(bytes) {
    const units = ["B", "KB", "MB", "GB", "TB"];
    const index = Math.min(units.length - 1, Math.floor(Math.log10(Math.max(1, bytes)) / 3));
    return Number((bytes / 1000 ** index).toFixed(2)) + " " + units[index];
}
