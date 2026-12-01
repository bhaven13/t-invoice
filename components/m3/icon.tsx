import * as React from "react";
import { cn } from "@/lib/utils";
import { ICONS, type IconName } from "./icons.generated";

export type { IconName };

interface IconProps extends Omit<React.SVGProps<SVGSVGElement>, "name"> {
    name: IconName;
    /** Filled variant (active / selected states). */
    filled?: boolean;
    size?: number;
}

/** Material Symbols Rounded, inlined as SVG (no icon-font download, works offline). */
export function Icon({ name, filled, size = 24, className, ...props }: IconProps) {
    const [outline, fill] = ICONS[name];
    return (
        <svg
            viewBox="0 -960 960 960"
            width={size}
            height={size}
            fill="currentColor"
            aria-hidden="true"
            focusable="false"
            className={cn("shrink-0", className)}
            {...props}
        >
            <path d={filled ? fill : outline} />
        </svg>
    );
}
