"use client";

import { useParams } from "next/navigation";
import { ClientDetailScreen } from "@/features/clients/client-detail-screen";

export default function Page() {
    const { id } = useParams<{ id: string }>();
    return <ClientDetailScreen id={id} />;
}
