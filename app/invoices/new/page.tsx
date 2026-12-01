"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { PageLoader } from "@/components/m3";
import { InvoiceEditor } from "@/features/invoices/invoice-editor";

function NewInvoice() {
    const clientId = useSearchParams().get("client_id");
    return <InvoiceEditor presetClientId={clientId} />;
}

export default function Page() {
    return (
        <Suspense fallback={<PageLoader />}>
            <NewInvoice />
        </Suspense>
    );
}
