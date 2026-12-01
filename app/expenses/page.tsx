import { Suspense } from "react";
import { PageLoader } from "@/components/m3";
import { ExpenseListScreen } from "@/features/expenses/expense-list-screen";

export default function Page() {
    return (
        <Suspense fallback={<PageLoader />}>
            <ExpenseListScreen />
        </Suspense>
    );
}
