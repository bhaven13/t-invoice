"use client";

import { useParams } from "next/navigation";
import { ClientEditor } from "@/features/clients/client-editor";

export default function Page() {
    const { id } = useParams<{ id: string }>();
    return <ClientEditor id={id} />;
}
