const onVercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;

/** The public address, for links that have to be absolute. Vercel's own address stands in until SITE_URL is set. */
export const siteUrl = process.env.SITE_URL || (onVercel ? `https://${onVercel}` : "http://localhost:3000");
