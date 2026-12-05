/**
 * Znak Inicjatywy Projektowej odtworzony w SVG z logo na stronie
 * (kropka i trzy zaokrąglone belki), obok sygnatura małymi literami.
 */
export function LogoMark({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 44 64"
      width={(size * 44) / 64}
      height={size}
      className={className}
      aria-hidden="true"
      fill="currentColor"
    >
      <circle cx="8.5" cy="5.5" r="5" />
      <rect x="3.5" y="15" width="10" height="34" rx="5" />
      <rect x="17" y="15" width="10" height="45" rx="5" />
      <rect x="30.5" y="15" width="10" height="34" rx="5" />
    </svg>
  );
}

export function Logo({ subtitle }: { subtitle?: string }) {
  return (
    <div className="flex items-center gap-3 text-ink">
      <LogoMark size={34} />
      <div className="leading-[1.05]">
        <div className="text-[15px] font-normal tracking-[-0.01em]">inicjatywa</div>
        <div className="text-[15px] font-normal tracking-[-0.01em]">projektowa</div>
        {subtitle && <div className="eyebrow mt-1.5 !text-[9.5px]">{subtitle}</div>}
      </div>
    </div>
  );
}
