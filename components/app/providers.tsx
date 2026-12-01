"use client";

import { SWRConfig } from "swr";
import { Toaster } from "sonner";
import { UpdateWatcher } from "./update-watcher";

/** App-wide data + feedback config. */
export function AppProviders({ children }: { children: React.ReactNode }) {
    return (
        <SWRConfig
            value={{
                revalidateOnFocus: true, // app back in foreground -> fresh data
                revalidateOnReconnect: true,
                focusThrottleInterval: 15_000,
                dedupingInterval: 4_000,
                keepPreviousData: true,
                errorRetryCount: 2,
            }}
        >
            {children}
            <UpdateWatcher />
            <Toaster
                position="bottom-center"
                offset={{ bottom: 24 }}
                mobileOffset={{ bottom: "calc(env(safe-area-inset-bottom) + 96px)" }}
                gap={8}
                toastOptions={{
                    unstyled: true,
                    classNames: {
                        toast: "flex w-[calc(100vw-32px)] max-w-[560px] items-center gap-3 rounded-xs bg-inverse-surface px-4 py-3.5 text-inverse-on-surface shadow-3 type-body-m",
                        title: "flex-1",
                        description: "opacity-80 type-body-s",
                        actionButton: "shrink-0 rounded-full px-2 py-1 type-label-l text-inverse-primary",
                        cancelButton: "shrink-0 rounded-full px-2 py-1 type-label-l text-inverse-on-surface/80",
                        icon: "hidden",
                    },
                }}
            />
        </SWRConfig>
    );
}
