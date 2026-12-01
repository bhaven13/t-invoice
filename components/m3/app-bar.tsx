"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { IconButton } from "./button";
import type { IconName } from "./icon";

interface TopAppBarProps {
    title: string;
    subtitle?: React.ReactNode;
    /** "large" = big headline that scrolls away and collapses into the bar (list/home screens). */
    variant?: "small" | "large";
    /** Back/close navigation: href, callback, or `true` for router.back(). */
    back?: string | (() => void) | true;
    backIcon?: IconName;
    backLabel?: string;
    actions?: React.ReactNode;
    /** Content under the large title (search, filter chips). Scrolls with the page. */
    below?: React.ReactNode;
    className?: string;
}

/**
 * M3 top app bar. The bar itself is sticky and only 64px tall; on large
 * screens the headline sits in the page flow and the compact title fades
 * into the bar once it scrolls out of view (so headers never eat the screen).
 */
export function TopAppBar({ title, subtitle, variant = "small", back, backIcon = "arrow_back", backLabel = "Back", actions, below, className }: TopAppBarProps) {
    const router = useRouter();
    const sentinel = React.useRef<HTMLDivElement>(null);
    const [scrolled, setScrolled] = React.useState(false);

    React.useEffect(() => {
        const el = sentinel.current;
        if (!el) return;
        const io = new IntersectionObserver(([e]) => setScrolled(!e.isIntersecting), { rootMargin: "-64px 0px 0px 0px" });
        io.observe(el);
        return () => io.disconnect();
    }, []);

    const showCompactTitle = variant === "small" || scrolled;

    const backButton =
        back === undefined ? null : (
            <IconButton
                icon={backIcon}
                label={backLabel}
                className="-ml-2"
                href={typeof back === "string" ? back : undefined}
                onClick={typeof back === "function" ? back : back === true ? () => (history.length > 1 ? router.back() : router.push("/")) : undefined}
            />
        );

    // A large title with nothing in the bar (no back, no actions) shouldn't
    // reserve an empty 64px row: the compact bar floats in only after scrolling.
    const floating = variant === "large" && back === undefined && !actions;

    const bar = (
        <div className="flex h-16 items-center gap-1">
            {backButton}
            <h1
                className={cn(
                    "min-w-0 flex-1 truncate type-title-l text-on-surface transition-opacity duration-200",
                    back !== undefined ? "pl-1" : "pl-0",
                    showCompactTitle ? "opacity-100" : "opacity-0"
                )}
                aria-hidden={!showCompactTitle}
            >
                {title}
            </h1>
            {actions && <div className="-mr-2 flex shrink-0 items-center gap-1">{actions}</div>}
        </div>
    );

    return (
        <>
            {floating ? (
                <>
                    <header
                        aria-hidden={!scrolled}
                        className={cn(
                            "fixed inset-x-0 top-0 z-30 bg-surface-container px-4 pt-[env(safe-area-inset-top)] transition-[opacity,transform] duration-200 [transition-timing-function:var(--ease-standard)] expanded:left-[var(--nav-rail-w)]",
                            scrolled ? "opacity-100" : "pointer-events-none -translate-y-2 opacity-0",
                            className
                        )}
                    >
                        <div className="mx-auto max-w-[760px] expanded:px-4">{bar}</div>
                    </header>
                    <div aria-hidden className="h-[calc(env(safe-area-inset-top)+24px)]" />
                </>
            ) : (
                <header
                    className={cn(
                        "sticky top-0 z-30 -mx-4 px-4 pt-[env(safe-area-inset-top)] transition-colors duration-200",
                        scrolled ? "bg-surface-container" : "bg-surface",
                        className
                    )}
                >
                    {bar}
                </header>
            )}
            {variant === "small" && <div ref={sentinel} aria-hidden className="h-px" />}
            {variant === "large" && (
                <div className="pb-2 pt-1">
                    <p className="type-headline-m type-headline-em text-on-surface">{title}</p>
                    {subtitle && <p className="mt-1 type-body-m text-on-surface-variant">{subtitle}</p>}
                    <div ref={sentinel} aria-hidden className="h-px" />
                </div>
            )}
            {variant === "small" && subtitle && <p className="-mt-1 pb-2 type-body-m text-on-surface-variant">{subtitle}</p>}
            {below && <div className="pb-2 pt-2">{below}</div>}
        </>
    );
}
