"use client";

import { useParams } from "next/navigation";
import { InvoiceEditor } from "@/features/invoices/invoice-editor";

export default function Page() {
    const { id } = useParams<{ id: string }>();
    return <InvoiceEditor id={id} />;
}
