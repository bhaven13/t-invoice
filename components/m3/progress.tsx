import { cn } from "@/lib/utils";

/** Circular indeterminate progress (inline, inherits colour). */
export function Spinner({ size = 20, className }: { size?: number; className?: string }) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            className={cn("animate-[spin_0.9s_linear_infinite]", className)}
            role="progressbar"
            aria-label="Loading"
        >
            <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="3" />
            <path d="M12 2.5a9.5 9.5 0 0 1 9.5 9.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
    );
}

/** M3 Expressive loading indicator — a morphing shape, for waits under ~5s. */
export function LoadingIndicator({ size = 48, label = "Loading", className }: { size?: number; label?: string; className?: string }) {
    return (
        <span role="progressbar" aria-label={label} className={cn("inline-flex items-center justify-center", className)} style={{ width: size, height: size }}>
            <span
                className="block bg-primary animate-[morph_1.6s_var(--ease-emphasized)_infinite]"
                style={{ width: size * 0.62, height: size * 0.62 }}
            />
        </span>
    );
}

/** Thin linear progress pinned to the top of a container. */
export function LinearProgress({ className }: { className?: string }) {
    return (
        <div role="progressbar" aria-label="Loading" className={cn("h-1 w-full overflow-hidden rounded-full bg-secondary-container", className)}>
            <div className="h-full w-1/3 rounded-full bg-primary animate-[linear-slide_1.2s_var(--ease-emphasized)_infinite]" />
            <style>{`@keyframes linear-slide{0%{transform:translateX(-100%)}100%{transform:translateX(300%)}}`}</style>
        </div>
    );
}

export function PageLoader() {
    return (
        <div className="flex min-h-[60dvh] items-center justify-center">
            <LoadingIndicator />
        </div>
    );
}
