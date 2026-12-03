import type { NextConfig } from "next";

const isGitHubPages = process.env.GITHUB_PAGES === "true";

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  poweredByHeader: false,
  basePath: isGitHubPages ? "/quotation_generator" : "",
  images: { unoptimized: true },
};

export default nextConfig;
