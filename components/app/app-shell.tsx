"use client";

import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { NavigationBar, NavigationRail, PullToRefresh, type Destination } from "@/components/m3";
import { refreshAll } from "@/lib/data/mutations";
import { Suspense } from "react";
import { NavigationProgress } from "./navigation-progress";

const TABS = [
    { label: "Home", href: "/", icon: "home", match: (p: string) => p === "/" },
    { label: "Invoices", href: "/invoices", icon: "receipt_long", match: (p: string) => p.startsWith("/invoices") || p.startsWith("/retainers") },
    { label: "Clients", href: "/clients", icon: "group", match: (p: string) => p.startsWith("/clients") },
    { label: "Expenses", href: "/expenses", icon: "account_balance_wallet", match: (p: string) => p.startsWith("/expenses") },
    { label: "Settings", href: "/settings", icon: "settings", match: (p: string) => p.startsWith("/settings") },
] as const;

/** Full-screen task screens (forms, invoice detail with its own toolbar) hide the nav bar. */
export function isFocusRoute(pathname: string) {
    return pathname.endsWith("/new") || pathname.includes("/edit") || /^\/invoices\/[^/]+$/.test(pathname);
}
const isFormRoute = (p: string) => p.endsWith("/new") || p.includes("/edit");

export function AppShell({ children }: { children: React.ReactNode }) {
    const pathname = usePathname() || "/";
    const focus = isFocusRoute(pathname);
    const items: Destination[] = TABS.map((t) => ({ label: t.label, href: t.href, icon: t.icon, active: t.match(pathname) }));

    return (
        <>
            <Suspense fallback={null}>
                <NavigationProgress />
            </Suspense>
            <NavigationRail items={items} />
            <div className="expanded:pl-[var(--nav-rail-w)]">
                <main
                    className={cn(
                        "mx-auto w-full max-w-[760px] px-4 expanded:px-8",
                        focus
                            ? "pb-[calc(env(safe-area-inset-bottom)+24px)]"
                            : "pb-[calc(var(--nav-bar-h)+env(safe-area-inset-bottom)+96px)] expanded:pb-24"
                    )}
                >
                    {children}
                </main>
            </div>
            {!focus && <NavigationBar items={items} />}
            {!isFormRoute(pathname) && <PullToRefresh onRefresh={refreshAll} />}
        </>
    );
}
