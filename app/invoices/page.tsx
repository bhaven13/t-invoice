import { Suspense } from "react";
import { PageLoader } from "@/components/m3";
import { InvoiceListScreen } from "@/features/invoices/invoice-list-screen";

export default function Page() {
    return (
        <Suspense fallback={<PageLoader />}>
            <InvoiceListScreen />
        </Suspense>
    );
}
