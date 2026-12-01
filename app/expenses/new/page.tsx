"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { PageLoader } from "@/components/m3";
import { ExpenseEditor } from "@/features/expenses/expense-editor";

function NewExpense() {
    return <ExpenseEditor month={useSearchParams().get("m")} />;
}

export default function Page() {
    return (
        <Suspense fallback={<PageLoader />}>
            <NewExpense />
        </Suspense>
    );
}
