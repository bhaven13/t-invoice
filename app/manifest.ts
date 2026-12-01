import { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
    return {
        id: "/",
        name: "T-Invoice — GST invoicing",
        short_name: "T-Invoice",
        description: "GST invoicing for agencies and freelancers",
        start_url: "/?source=pwa",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#f8fafd",
        theme_color: "#f8fafd",
        categories: ["business", "finance", "productivity"],
        shortcuts: [
            { name: "New invoice", url: "/invoices/new" },
            { name: "Unpaid invoices", url: "/invoices?filter=unpaid" },
            { name: "Add expense", url: "/expenses/new" },
        ],
        icons: [
            { src: "/web-app-manifest-192x192.png", sizes: "192x192", type: "image/png", purpose: "any" },
            { src: "/web-app-manifest-512x512.png", sizes: "512x512", type: "image/png", purpose: "any" },
            { src: "/web-app-manifest-192x192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
            { src: "/web-app-manifest-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
            { src: "/icon.png", sizes: "1024x1024", type: "image/png", purpose: "any" },
        ],
    };
}
