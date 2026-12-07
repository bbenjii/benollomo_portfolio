export const metadata = {
    title: "File transfers · Ben Ollomo",
    robots: {index: false, follow: false},
    referrer: "no-referrer",
};

export default function TransferLayout({children}) {
    return <main className="mx-auto max-w-xl px-4 py-12 sm:py-16">{children}</main>;
}
