"use client";

import { useParams } from "next/navigation";
import { InvoiceDetailScreen } from "@/features/invoices/invoice-detail-screen";

export default function Page() {
    const { id } = useParams<{ id: string }>();
    return <InvoiceDetailScreen id={id} />;
}
