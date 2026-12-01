import type { Metadata, Viewport } from "next";
import { Google_Sans_Flex } from "next/font/google";
import "./globals.css";
import { AppProviders } from "@/components/app/providers";
import { PasscodeGuard } from "@/components/app/passcode-guard";
import { AppShell } from "@/components/app/app-shell";
import { SPLASH_SCREENS } from "@/lib/splash";

const sans = Google_Sans_Flex({
    subsets: ["latin"],
    variable: "--font-google-sans",
    display: "swap",
    axes: ["ROND", "opsz"],
});

export const viewport: Viewport = {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: "#f8fafd",
};

export const metadata: Metadata = {
    title: process.env.NEXT_PUBLIC_DEMO_MODE === "1" ? "T-Invoice — GST invoicing app for agencies (demo)" : "T-Invoice",
    description: "Mobile-first GST invoicing for Indian agencies and freelancers: GST-ready PDF invoices, payments, retainers, expenses and GSTR-1 reports. Installable PWA.",
    keywords: ["GST invoice", "invoice app India", "GST billing software", "GSTR-1", "PWA", "freelancer invoicing", "agency invoicing"],
    applicationName: "T-Invoice",
    icons: {
        icon: [
            { url: "/brand/app-icon.svg", type: "image/svg+xml" },
            { url: "/icon.png", type: "image/png", sizes: "1024x1024" },
        ],
        apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
    },
    // Real installs are private; only a demo deployment may appear in search.
    robots:
        process.env.NEXT_PUBLIC_DEMO_MODE === "1"
            ? { index: true, follow: true }
            : { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false, noimageindex: true } },
    appleWebApp: {
        capable: true,
        statusBarStyle: "default",
        title: "T-Invoice",
        startupImage: SPLASH_SCREENS.map((s) => ({ url: `/splash?w=${s.w}&h=${s.h}`, media: s.media })),
    },
    formatDetection: { telephone: false, email: false, address: false, date: false },
    // Next.js only emits the generic tag; iOS still needs Apple's for launch screens.
    other: { "apple-mobile-web-app-capable": "yes" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
    return (
        <html lang="en-IN" className={sans.variable}>
            <body>
                <AppProviders>
                    <PasscodeGuard>
                        <AppShell>{children}</AppShell>
                    </PasscodeGuard>
                </AppProviders>
            </body>
        </html>
    );
}
