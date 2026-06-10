import withSerwistInit from "@serwist/next";

const withSerwist = withSerwistInit({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV === "development",
});

const nextConfig = {
  turbopack: {
    resolveAlias: {
      // wagmi's tempo/Connectors.js dynamically imports 'accounts' which
      // doesn't exist as a standalone package — stub it for Turbopack builds
      accounts: "./src/lib/stubs/accounts.ts",
    },
  },
  images: {
    remotePatterns: [
      { protocol: "https" as const, hostname: "**" },
    ],
  },
};

export default withSerwist(nextConfig);
