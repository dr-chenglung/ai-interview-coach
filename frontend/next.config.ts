import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // start.ps1 opens a Cloudflare quick tunnel first and passes its exact host
  // name here (ALLOWED_DEV_ORIGIN, comma-separated), so only this session's
  // public address may load the dev server's files.
  allowedDevOrigins: process.env.ALLOWED_DEV_ORIGIN
    ? process.env.ALLOWED_DEV_ORIGIN.split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : undefined,
};

export default nextConfig;
