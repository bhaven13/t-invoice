"use client";

import { useParams } from "next/navigation";
import { ExpenseEditor } from "@/features/expenses/expense-editor";

export default function Page() {
    const { id } = useParams<{ id: string }>();
    return <ExpenseEditor id={id} />;
}
