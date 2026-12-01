"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import { Icon, type IconName } from "./icon";

export interface Destination {
    label: string;
    href: string;
    icon: IconName;
    active: boolean;
}

/** M3 navigation bar (phones): pill indicator behind the active icon. */
export function NavigationBar({ items }: { items: Destination[] }) {
    return (
        <nav
            aria-label="Main"
            className="fixed inset-x-0 bottom-0 z-40 bg-surface-container pb-[env(safe-area-inset-bottom)] expanded:hidden"
        >
            <div className="mx-auto flex h-20 max-w-[640px] items-stretch">
                {items.map((d) => (
                    <Link
                        key={d.href}
                        href={d.href}
                        aria-current={d.active ? "page" : undefined}
                        className="group flex flex-1 flex-col items-center justify-center gap-1 pt-1"
                    >
                        <span
                            className={cn(
                                "state-layer flex h-8 w-14 items-center justify-center rounded-full transition-[background-color,width] duration-300 [transition-timing-function:var(--ease-spring-fast)]",
                                d.active ? "bg-secondary-container text-on-secondary-container" : "w-8 text-on-surface-variant group-hover:w-14"
                            )}
                        >
                            <Icon name={d.icon} filled={d.active} />
                        </span>
                        <span className={cn("type-label-m", d.active ? "text-on-surface font-[700]" : "text-on-surface-variant")}>
                            {d.label}
                        </span>
                    </Link>
                ))}
            </div>
        </nav>
    );
}

/** M3 navigation rail (tablets / desktop). */
export function NavigationRail({ items, header }: { items: Destination[]; header?: React.ReactNode }) {
    return (
        <nav
            aria-label="Main"
            className="fixed inset-y-0 left-0 z-40 hidden w-[var(--nav-rail-w)] flex-col items-center gap-3 bg-surface pt-6 expanded:flex"
        >
            {header}
            <div className="mt-4 flex flex-col gap-3">
                {items.map((d) => (
                    <Link
                        key={d.href}
                        href={d.href}
                        aria-current={d.active ? "page" : undefined}
                        className="group flex w-20 flex-col items-center gap-1"
                    >
                        <span
                            className={cn(
                                "state-layer flex h-8 w-14 items-center justify-center rounded-full",
                                d.active ? "bg-secondary-container text-on-secondary-container" : "text-on-surface-variant"
                            )}
                        >
                            <Icon name={d.icon} filled={d.active} />
                        </span>
                        <span className={cn("type-label-m", d.active ? "text-on-surface font-[700]" : "text-on-surface-variant")}>
                            {d.label}
                        </span>
                    </Link>
                ))}
            </div>
        </nav>
    );
}
