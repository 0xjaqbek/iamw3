"use client";

const CATEGORIES = [
  {
    label: "Hats",
    icon: (
      <svg viewBox="0 0 24 24" className="size-8 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M3 18h18M7 18l1-6h8l1 6M12 6a3 3 0 0 1 3 3H9a3 3 0 0 1 3-3z" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    description: "Caps, crowns, beanies & more",
  },
  {
    label: "Glasses",
    icon: (
      <svg viewBox="0 0 24 24" className="size-8 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="1.5">
        <circle cx="7.5" cy="12" r="3.5" />
        <circle cx="16.5" cy="12" r="3.5" />
        <path d="M11 12h2M3.5 10c-.5-1.5 0-3 1-3M20.5 10c.5-1.5 0-3-1-3" strokeLinecap="round" />
      </svg>
    ),
    description: "Sunglasses, goggles & frames",
  },
  {
    label: "Speech Bubbles",
    icon: (
      <svg viewBox="0 0 24 24" className="size-8 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    description: "Quotes, exclamations & thought bubbles",
  },
];

export function AccessoriesTool() {
  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">Accessories</h3>
        <p className="text-xs text-muted-foreground">
          Add fun accessories to your NFT character.
        </p>
      </div>

      <div className="rounded-lg border border-dashed border-border bg-muted/30 p-4 text-center">
        <p className="text-sm font-medium text-muted-foreground">Coming Soon</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Accessory assets are being prepared. Categories available:
        </p>
      </div>

      <div className="flex flex-col gap-2">
        {CATEGORIES.map(({ label, icon, description }) => (
          <div
            key={label}
            className="flex items-center gap-3 rounded-lg border border-border bg-muted/20 p-3 opacity-60"
          >
            <div className="flex size-12 shrink-0 items-center justify-center rounded-md border border-border bg-background">
              {icon}
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-medium">{label}</span>
              <span className="text-xs text-muted-foreground">{description}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
