// Marca de Ercada: una C en forma de pin que abraza una e, y el nombre
// dibujado con los mismos trazos. Sin hooks: sirve en servidor y cliente.

const strokeProps = {
  fill: "none",
  strokeWidth: 10,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export const MARK_PIN =
  "M78 19.3A36 36 0 0 0 18 58C26 74 40 85 50 95C57 88 65 81 72 71";
export const MARK_LETTER = "M35 43H65A15 15 0 1 0 60 54";
export const WORDMARK =
  "M7.5 43H40.5A16.5 16.5 0 1 0 34.5 55.7" +
  "M59 60V43A16 16 0 0 1 74 27" +
  "M115.7 31.3A16.5 16.5 0 1 0 115.7 54.7" +
  "M163.5 43A16.5 16.5 0 1 0 130.5 43A16.5 16.5 0 1 0 163.5 43M163.5 26.5V60" +
  "M215.5 43A16.5 16.5 0 1 0 182.5 43A16.5 16.5 0 1 0 215.5 43M215.5 5V60" +
  "M267.5 43A16.5 16.5 0 1 0 234.5 43A16.5 16.5 0 1 0 267.5 43M267.5 26.5V60";

export function ErcadaMark({
  className,
  pin = "#ffffff",
  letter = "#fcd34d",
}: {
  className?: string;
  pin?: string;
  letter?: string;
}) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true" {...strokeProps}>
      <path d={MARK_PIN} stroke={pin} />
      <path d={MARK_LETTER} stroke={letter} />
    </svg>
  );
}

export function ErcadaWordmark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 275 66"
      className={className}
      aria-hidden="true"
      stroke="currentColor"
      {...strokeProps}
    >
      <path d={WORDMARK} />
    </svg>
  );
}

/** Símbolo sobre un cuadro verde, para encabezar formularios de cuenta. */
export function BrandBadge() {
  return (
    <span className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-2xl bg-emerald-700">
      <ErcadaMark className="h-14 w-14" />
    </span>
  );
}
