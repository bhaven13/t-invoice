import type { MetadataRoute } from "next";

/**
 * Crawlers may fetch pages only so they can SEE the noindex signal
 * (X-Robots-Tag header + <meta name="robots">). Blocking them here would
 * hide that signal and let a bare URL still appear in results if linked.
 * Nothing is indexable: every response says noindex, and all data sits
 * behind the passcode + database security.
 */
export default function robots(): MetadataRoute.Robots {
    return {
        rules: [{ userAgent: "*", allow: "/" }],
    };
}
