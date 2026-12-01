import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { InkTool } from "@/lib/ink/types";

export type SketchToolIconProps = {
  active?: boolean;
  accentColor?: string;
  className?: string;
};

/** Original, scalable tool artwork: upright nibs, realistic materials and quiet ink accents. */
function ToolSvg({
  className,
  children,
  viewBox = "0 0 32 64",
}: {
  className?: string;
  viewBox?: string;
  children: (gradient: (material: string) => string) => ReactNode;
}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const gradient = (material: string) => "url(#" + id + "-" + material + ")";
  return (
    <svg
      viewBox={viewBox}
      fill="none"
      className={cn("block", className)}
      style={{ filter: "drop-shadow(0 1.5px 1.6px rgba(0,0,0,.16))" }}
      aria-hidden="true"
      shapeRendering="geometricPrecision"
    >
      <defs>
        <linearGradient id={id + "-white"}>
          <stop stopColor="#c6c8cc" />
          <stop offset=".19" stopColor="#e9eaed" />
          <stop offset=".44" stopColor="#ffffff" />
          <stop offset=".72" stopColor="#f4f4f6" />
          <stop offset="1" stopColor="#bfc1c6" />
        </linearGradient>
        <linearGradient id={id + "-metal"}>
          <stop stopColor="#858a91" />
          <stop offset=".24" stopColor="#d9dce0" />
          <stop offset=".48" stopColor="#f8fafc" />
          <stop offset=".68" stopColor="#c9cdd2" />
          <stop offset="1" stopColor="#858a91" />
        </linearGradient>
        <linearGradient id={id + "-graphite"}>
          <stop stopColor="#40434a" />
          <stop offset=".33" stopColor="#676a71" />
          <stop offset=".55" stopColor="#55585f" />
          <stop offset="1" stopColor="#24262b" />
        </linearGradient>
        <linearGradient id={id + "-wood"}>
          <stop stopColor="#c99563" />
          <stop offset=".4" stopColor="#f0d3ad" />
          <stop offset=".65" stopColor="#e6bc8b" />
          <stop offset="1" stopColor="#b47b49" />
        </linearGradient>
        <linearGradient id={id + "-rubber"}>
          <stop stopColor="#d88f9b" />
          <stop offset=".34" stopColor="#f5bbc4" />
          <stop offset=".65" stopColor="#f9ccd2" />
          <stop offset="1" stopColor="#d78f9b" />
        </linearGradient>
      </defs>
      {children(gradient)}
    </svg>
  );
}

export function FinePenIcon({ className, accentColor = "#202124" }: SketchToolIconProps) {
  return (
    <ToolSvg className={className}>
      {(g) => (
        <>
          <path d="M10.5 26H21.5V57.2Q21.5 61 18 61H14Q10.5 61 10.5 57.2Z" fill={g("white")} stroke="#a4a7ad" strokeWidth=".45" />
          <path d="M10.5 26L13.5 15H18.5L21.5 26Z" fill={g("white")} stroke="#a4a7ad" strokeWidth=".4" />
          <path d="M13.5 15L15.3 6.2Q16 4.5 16.7 6.2L18.5 15Z" fill={g("metal")} stroke="#858a91" strokeWidth=".4" />
          <path d="M15.4 6.2V3.6Q16 2.5 16.6 3.6V6.2Z" fill={accentColor} />
          <path d="M11 28H21V30.8H11Z" fill={accentColor} />
          <path d="M13 33V56" stroke="white" strokeWidth=".8" strokeLinecap="round" opacity=".8" />
          <path d="M11 57H21" stroke="#a9abb0" strokeWidth=".45" opacity=".65" />
        </>
      )}
    </ToolSvg>
  );
}

export function FountainPenIcon({ className, accentColor = "#202124" }: SketchToolIconProps) {
  return (
    <ToolSvg className={className}>
      {(g) => (
        <>
          <path d="M9.5 30H22.5V56.5Q22.5 61 18.5 61H13.5Q9.5 61 9.5 56.5Z" fill={g("white")} stroke="#a4a7ad" strokeWidth=".45" />
          <path d="M11 20H21L22.5 31H9.5Z" fill={g("graphite")} />
          <path d="M16 3L22 16Q22.5 20 19 24H13Q9.5 20 10 16Z" fill={g("metal")} stroke="#777c84" strokeWidth=".45" />
          <path d="M16 4V15.5" stroke={accentColor} strokeWidth=".85" strokeLinecap="round" />
          <circle cx="16" cy="16.5" r="1.15" fill={accentColor} />
          <path d="M10 31H22V34H10Z" fill={accentColor} />
          <path d="M12 38V56" stroke="white" strokeWidth=".8" strokeLinecap="round" opacity=".8" />
        </>
      )}
    </ToolSvg>
  );
}

export function MarkerIcon({ className, accentColor = "#e44949" }: SketchToolIconProps) {
  return (
    <ToolSvg className={className}>
      {(g) => (
        <>
          <path d="M8 30H24V56Q24 61 19 61H13Q8 61 8 56Z" fill={g("white")} stroke="#a4a7ad" strokeWidth=".45" />
          <path d="M10.5 18H21.5L24 30H8Z" fill={g("white")} stroke="#a4a7ad" strokeWidth=".45" />
          <path d="M12 9L20 5L21 18H11Z" fill={accentColor} />
          <path d="M12 9L20 5" stroke="#18181b" strokeWidth=".55" opacity=".25" />
          <path d="M8.5 31H23.5V35H8.5Z" fill={accentColor} />
          <path d="M11 38V55" stroke="white" strokeWidth="1" strokeLinecap="round" opacity=".8" />
          <path d="M8.5 56H23.5" stroke="#9da0a6" strokeWidth=".45" opacity=".7" />
        </>
      )}
    </ToolSvg>
  );
}

export function PencilIcon({ className, accentColor = "#4b4d52" }: SketchToolIconProps) {
  return (
    <ToolSvg className={className}>
      {(g) => (
        <>
          <path d="M10 22H22V57.5L19 61H13L10 57.5Z" fill={g("graphite")} stroke="#2d3035" strokeWidth=".4" />
          <path d="M10 22L16 4L22 22L19 24L16 22L13 24Z" fill={g("wood")} stroke="#bb8e62" strokeWidth=".35" />
          <path d="M16 3L18.5 11H13.5Z" fill={accentColor} stroke="#24262b" strokeWidth=".35" />
          <path d="M13 24V57M19 24V57" stroke="#e5e7eb" strokeWidth=".65" opacity=".23" />
          <path d="M10.5 53H21.5V56.5H10.5Z" fill={accentColor} stroke="#a1a1aa" strokeWidth=".3" />
          <path d="M13 61H19" stroke="#27272a" strokeWidth=".5" />
        </>
      )}
    </ToolSvg>
  );
}

export function HighlighterIcon({ className, accentColor = "#f6ce35" }: SketchToolIconProps) {
  return (
    <ToolSvg className={className}>
      {(g) => (
        <>
          <path d="M7.5 29H24.5V55.5Q24.5 61 19 61H13Q7.5 61 7.5 55.5Z" fill={g("white")} stroke="#a4a7ad" strokeWidth=".45" />
          <path d="M10 17H22L24.5 29H7.5Z" fill={g("white")} stroke="#a4a7ad" strokeWidth=".4" />
          <path d="M11 8L21 3.5V17H11Z" fill={accentColor} />
          <path d="M11 8L21 3.5" stroke="#806000" strokeWidth=".5" opacity=".4" />
          <path d="M8 30H24V37H8Z" fill={accentColor} />
          <rect x="10" y="40" width="12" height="13" rx="2.5" fill={accentColor} opacity=".15" />
          <path d="M10.5 39V55" stroke="white" strokeWidth=".85" strokeLinecap="round" opacity=".85" />
        </>
      )}
    </ToolSvg>
  );
}

export function EraserIcon({ className }: SketchToolIconProps) {
  return (
    <ToolSvg className={className}>
      {(g) => (
        <>
          <path d="M8.5 24H23.5V56.5Q23.5 61 19 61H13Q8.5 61 8.5 56.5Z" fill={g("white")} stroke="#a4a7ad" strokeWidth=".45" />
          <path d="M8.5 24V12Q8.5 5 16 5Q23.5 5 23.5 12V24Z" fill={g("rubber")} stroke="#cf8a97" strokeWidth=".5" />
          <path d="M8.5 24H23.5V27.5H8.5Z" fill={g("metal")} />
          <path d="M11.5 32V55" stroke="white" strokeWidth=".85" strokeLinecap="round" opacity=".8" />
        </>
      )}
    </ToolSvg>
  );
}

export function RulerIcon({ className }: SketchToolIconProps) {
  return (
    <ToolSvg className={className}>
      {(g) => (
        <>
          <rect x="9" y="4" width="14" height="56" rx="2.5" fill={g("white")} fillOpacity=".82" stroke="#9da0a6" strokeWidth=".65" />
          <path d="M20.5 7V57" stroke="white" strokeWidth=".75" opacity=".8" />
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} d={"M9.5 " + (8 + i * 4.3) + "H" + (i % 2 ? 14 : 17)} stroke="#646971" strokeWidth=".85" strokeLinecap="round" />
          ))}
        </>
      )}
    </ToolSvg>
  );
}

export function LassoIcon({ className }: SketchToolIconProps) {
  const loop = "M9 41C1 35 5 21 15 20C25 19 31 29 25 38C21 44 12 45 9 41L5 49";
  return (
    <ToolSvg className={className}>
      {() => (
        <>
          <path d={loop} stroke="#ffffff" strokeWidth="4" strokeLinecap="round" strokeDasharray="3.4 3.1" opacity=".8" />
          <path d={loop} stroke="#62666e" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="3.4 3.1" />
        </>
      )}
    </ToolSvg>
  );
}

/** Notepad dock tools are intentionally long: their bodies continue below the
 * clipped tray. This is separate from the full silhouettes in the quick tools. */
export function DockToolIcon({
  tool,
  className,
  accentColor,
}: SketchToolIconProps & { tool: InkTool }) {
  const ink = accentColor ?? (tool === "highlighter" ? "#f4cf32" : "#202124");
  return (
    <ToolSvg className={className} viewBox="0 0 32 100">
      {(g) => {
        const barrel = (left: number, top: number, right: number) => (
          <>
            <path d={`M${left} ${top}H${right}V100H${left}Z`} fill={g("white")} stroke="#bfc1c5" strokeWidth=".35" />
            <path d={`M${left + 2} ${top + 2}V100`} stroke="white" strokeWidth=".8" opacity=".7" />
          </>
        );
        switch (tool) {
          case "fineline":
            return <>
              {barrel(10, 32, 22)}
              <path d="M10 32L13 18H19L22 32Z" fill={g("white")} stroke="#bfc1c5" strokeWidth=".35" />
              <path d="M13 18L15.4 4H16.6L19 18Z" fill={g("metal")} stroke="#95999f" strokeWidth=".35" />
              <path d="M15.5 4V2.3Q16 1 16.5 2.3V4Z" fill={ink} />
              <path d="M11 34H21" stroke={ink} strokeWidth="1.5" />
            </>;
          case "fountain":
            return <>
              {barrel(9, 34, 23)}
              <path d="M9 34L12 17H20L23 34Z" fill={g("white")} stroke="#bfc1c5" strokeWidth=".35" />
              <path d="M16 1.5L20 17H12Z" fill={g("metal")} stroke="#92969c" strokeWidth=".35" />
              <path d="M16 1.5L17.6 8H14.4Z" fill={ink} />
              <path d="M16 7V16" stroke={ink} strokeWidth=".65" />
              <rect x="9" y="34" width="14" height="2.8" fill={ink} />
            </>;
          case "marker":
            return <>
              {barrel(8, 38, 24)}
              <path d="M8 38L10.5 25H21.5L24 38Z" fill={g("white")} stroke="#bfc1c5" strokeWidth=".35" />
              <rect x="11.5" y="13" width="9" height="12" rx="1.2" fill={g("white")} stroke="#bfc1c5" strokeWidth=".35" />
              <path d="M14 12V4L18 2V12Z" fill={ink} />
              <path d="M12 13H20M10.5 25H21.5" stroke="#a6a8ae" strokeWidth=".7" />
              <rect x="8" y="45" width="16" height="2.4" fill={ink} />
            </>;
          case "pencil":
            return <>
              {barrel(10, 34, 22)}
              <path d="M10 34L16 2L22 34Z" fill={g("white")} stroke="#bfc1c5" strokeWidth=".35" />
              <path d="M16 2L17.6 10H14.4Z" fill={ink} />
              {Array.from({ length: 7 }, (_, i) => (
                <path key={i} d={`M${14.7 - i * .65} ${11 + i * 3.2}L${17.6 + i * .56} ${7.9 + i * 3.2}`} stroke="#8b8d92" strokeWidth=".85" opacity=".75" />
              ))}
              <path d="M10 34H22" stroke={ink} strokeWidth="1.25" opacity=".8" />
            </>;
          case "highlighter":
            return <>
              {barrel(8, 39, 24)}
              <path d="M8 39L11 20H21L24 39Z" fill={g("white")} stroke="#bfc1c5" strokeWidth=".35" />
              <path d="M12 9L21 3V20H12Z" fill={ink} />
              <path d="M12 9L21 3" stroke="#777" strokeWidth=".4" opacity=".4" />
              <rect x="8" y="40" width="16" height="7" fill={ink} />
              <path d="M11 52H21" stroke="#d0d1d4" strokeWidth=".45" />
            </>;
          case "eraser":
            return <>
              {barrel(8.5, 28, 23.5)}
              <path d="M8.5 28V9Q8.5 5 13 5H19Q23.5 5 23.5 9V28Z" fill={g("rubber")} stroke="#d6a1ab" strokeWidth=".4" />
              <path d="M8.5 28H23.5" stroke="#c0c2c7" strokeWidth=".7" />
            </>;
          case "ruler":
            return <>
              <rect x="8" y="3" width="16" height="99" rx="2" fill={g("white")} fillOpacity=".95" stroke="#b6b8bd" strokeWidth=".5" />
              {Array.from({ length: 19 }, (_, i) => (
                <path key={i} d={`M8.5 ${8 + i * 4.7}H${i % 2 ? 13.5 : 17}`} stroke="#8b8d93" strokeWidth=".7" />
              ))}
              <path d="M22 5V100" stroke="white" strokeWidth=".8" />
            </>;
          case "lasso":
            return <path d="M9 45C1 39 5 25 15 24C25 23 31 33 25 42C21 48 12 49 9 45L5 53" stroke="#777980" strokeWidth="2" strokeLinecap="round" strokeDasharray="3.4 3.1" />;
        }
      }}
    </ToolSvg>
  );
}
