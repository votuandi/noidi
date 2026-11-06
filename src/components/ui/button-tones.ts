export const buttonTones = {
  orange: "bg-tangerine text-ink hover:bg-sun",
  yellow: "bg-sun text-ink hover:bg-white",
  blue: "bg-azure text-white hover:bg-azure-deep",
  outline: "border-2 border-white/60 text-white hover:bg-white hover:text-azure",
  outlineInk: "border-2 border-ink/20 text-ink hover:bg-mist",
  ink: "bg-ink text-white hover:bg-azure-deep",
  mist: "bg-mist text-ink hover:bg-sun",
};

export type ButtonTone = keyof typeof buttonTones;

export const buttonBase = "inline-flex min-h-13 items-center justify-center gap-2 rounded-full px-7 font-semibold transition-all duration-200 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0";
