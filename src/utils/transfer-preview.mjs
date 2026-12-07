const types = {
    jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
    gif: "image/gif", avif: "image/avif", pdf: "application/pdf",
    mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm",
};

export function previewType(name) {
    const extension = /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase();
    return Object.hasOwn(types, extension) ? types[extension] : null;
}

export const maxThumbnailBytes = 256 * 1024;
export const maxOriginalPreviewBytes = 4 * 1024 * 1024;
