import { Button, EmptyState } from "@/components/m3";

export default function NotFound() {
    return (
        <div className="flex min-h-[80dvh] items-center justify-center">
            <EmptyState
                icon="search"
                title="Page not found"
                message="This link doesn't go anywhere in T-Invoice."
                action={<Button icon="home" href="/">Go home</Button>}
            />
        </div>
    );
}
