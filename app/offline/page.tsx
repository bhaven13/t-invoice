"use client";

import { Button, EmptyState } from "@/components/m3";

export default function OfflinePage() {
    return (
        <div className="flex min-h-[80dvh] items-center justify-center">
            <EmptyState
                icon="wifi_off"
                title="You're offline"
                message="T-Invoice needs a connection to load your data. Reconnect and try again."
                action={<Button icon="refresh" onClick={() => location.reload()}>Try again</Button>}
            />
        </div>
    );
}
