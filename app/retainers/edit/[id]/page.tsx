"use client";

import { useParams } from "next/navigation";
import { RetainerEditor } from "@/features/retainers/retainer-editor";

export default function Page() {
    const { id } = useParams<{ id: string }>();
    return <RetainerEditor id={id} />;
}
