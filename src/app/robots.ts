import type { MetadataRoute } from "next";

// Family records are for members only: keep search engines out of everything but the front pages.
// (Private pages also send "X-Robots-Tag: noindex" and need a login anyway.)
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: ["/$", "/events"], disallow: ["/tree", "/people", "/account", "/admin", "/auth", "/dev", "/login", "/signup"] },
  };
}
