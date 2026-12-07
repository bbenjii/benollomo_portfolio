import {createHash} from "node:crypto";

// Amplify makes console variables available at build time. Only package the
// storage settings and a verifier for the owner key in the Next.js build.
const transferEnv = {};
if (process.env.AWS_APP_ID) {
    for (const name of ["TRANSFERS_BUCKET", "TRANSFERS_REGION"]) {
        if (process.env[name]) transferEnv[name] = process.env[name];
    }
    if (process.env.TRANSFERS_UPLOAD_KEY) {
        transferEnv.TRANSFERS_OWNER_DIGEST = createHash("sha256")
            .update("Bearer " + process.env.TRANSFERS_UPLOAD_KEY).digest("hex");
    }
}

/** @type {import('next').NextConfig} */
const nextConfig = {
    env: transferEnv,
    async redirects() {
        return [{source: "/photography", destination: "/pics", permanent: true}];
    },
};

export default nextConfig;
