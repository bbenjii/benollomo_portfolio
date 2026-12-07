This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.js`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Photography

The previous `/photography` route redirects permanently to `/pics`.

`/pics` renders `src/data/photography.json` as a responsive gallery with a fullscreen viewer. The catalog contains public original/thumbnail URLs, dimensions, and editable titles and alt text. Images load directly from the existing S3 storage; no storage credentials or running ChronoFrame instance are required.

The catalog is a snapshot of 123 photos from the local ChronoFrame database, refreshed on October 26, 2026, excluding photos in hidden albums. Uploads, deletions, and visibility changes do not sync automatically: update the catalog and rebuild to change the portfolio selection. Captions and descriptive alt text can be edited in the same file. The `infoSections` field includes grouped EXIF details, file information, and capture dates. Photos with coordinates have a `location` field used for the OpenStreetMap preview. `public/photography-histograms.json` contains 128-bin RGB/luminance histograms calculated from the thumbnails; refresh it alongside the catalog when changing photos.

The gallery supports country, city, camera, and lens filters, plus capture-date, title, file-size sorting, and shuffle. The compact toolbar opens floating filter and sort panels. Category tabs support multiple selections (OR within a category, AND between categories), with photo-detail search and clear-all. The viewer stays within the displayed result set and order. Shuffle stays stable while toggling controls or filtering until you shuffle again. These selections reset on page reload.

The viewer supports 1–4× zoom with buttons, double-click, wheel, or pinch; drag to pan while zoomed. Swiping between photos is enabled at 1×. The information button opens a ChronoFrame-style sidebar (or floating bottom panel on mobile) with basic information, shooting parameters, histogram, equipment, shooting mode, and technical parameters. Empty fields and sections are omitted. An optional `video` URL enables a LIVE badge and muted, inline playback with native controls. The current catalog has no Live Photo video pairs, so these controls remain hidden until matching videos are added. Playback support depends on the browser and video codec; failed playback returns to the still image with a message.

## File transfers

Open `/transfers/upload`, sign in with your owner key, choose or drop one file, and select 7 or 30 days. Keep the tab open until **Copy link** appears. The recipient can download without signing in. The owner key stays in tab memory, so refreshing requires signing in again.

The browser sends multipart uploads directly to S3 and retries interrupted parts. The portfolio stores the original filename with the object and issues short-lived download URLs capped at the transfer deadline. The S3 bucket is private and unversioned. Lifecycle rules remove expired files and abandon incomplete uploads after two days. S3 performs cleanup asynchronously. The public download route checks expiry on each request.

The upload page makes a small JPEG from supported images, the first page of a PDF, or a video frame. Images and PDFs up to 16 MiB are eligible. Videos use their first decoded frame. If it is nearly black, the browser samples the opening ten seconds and then later points for a visible still. The JPEG shares the original's private bucket, cleanup rule, and link deadline. PDFs up to 4 MiB open in a paginated reader. Larger PDFs use their saved first-page thumbnail when available. For older transfers without a thumbnail, the recipient page can preview a supported original up to 4 MiB. For videos with a missing or black poster, the browser can recover a frame from a sample of at most 4 MiB, including a trailing MP4/MOV index when it fits. Video playback starts on demand through an expiry-checked S3 link. All files can be downloaded until the transfer expires.

After owner sign-in, **Sent transfers** lists completed uploads by month. Open a row to copy its share link, preview or download an active file, and see its expiry and activity. The first visit imports originals still present under `7d/` and `30d/`. Small private records under `history/` survive file cleanup; keep the file-expiration rules scoped to the original prefixes. An expired entry cannot restore a deleted file. Counts begin when the history record is created, and measure viewer opens and download requests, including your own. Thumbnail loading and video playback do not count as downloads.

For AWS setup, `infra/transfers.yaml` defines a dedicated bucket, browser CORS, cleanup rules, and an IAM policy. When provisioning, set `SiteOrigin` to the exact HTTPS origin visitors use (default `https://benollomo.com`). Run the portfolio on Node.js 20 or later and attach the output `AppStoragePolicyArn` to its server runtime role. Set the following server-side environment variables in the hosting service, or in the existing ignored `.env` file for local development.

| Variable | Value |
| --- | --- |
| `TRANSFERS_BUCKET` | Stack output `TransfersBucket` |
| `TRANSFERS_REGION` | Stack output `TransfersRegion` |
| `TRANSFERS_UPLOAD_KEY` | A random owner key, for example the output of `openssl rand -hex 32`. Keep it in your password manager. |

On Amplify, set these three variables for the production branch and redeploy after changing them. The build packages the bucket, region, and a SHA-256 verifier for the key. Attach the stack's policy to the branch's SSR compute role so the running app can access the bucket.

When serving the app behind CloudFront, allow POST and forward the Authorization header to the Next.js origin for `/api/transfers`. Respect the app's cache directives for recipient pages and download redirects.

For local testing, the AWS SDK accepts `AWS_ENDPOINT_URL_S3` for a local S3 emulator. Configure the emulator's bucket CORS to allow the local app origin, PUT requests and the ETag response header. Use dummy AWS credentials with the emulator.

## Next.js resources

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
