import { libraryCopy } from "@/content/library";

type Props = { id: string; label: string; options: { value: string; label: string }[]; value: string | null; onChange(value: string | null): void };
export function FilterGroup({ id, label, options, value, onChange }: Props) {
  return <div role="group" aria-labelledby={id} className="flex min-w-0 flex-col gap-2 xl:flex-row xl:items-center">
    <span id={id} className="shrink-0 text-sm font-semibold text-ink xl:w-28">{label}</span>
    <div className="flex gap-2 overflow-x-auto pb-1 md:flex-wrap md:overflow-visible">
      {[{ value: null, label: libraryCopy.all }, ...options].map(option => <button key={option.value ?? "all"} type="button"
        aria-pressed={value === option.value} onClick={() => onChange(value === option.value ? null : option.value)}
        className={`min-h-11 shrink-0 rounded-full border-2 px-4 text-sm font-semibold transition-colors duration-150 active:scale-[0.97] motion-reduce:transform-none motion-reduce:transition-none ${value === option.value ? "border-azure bg-azure text-white" : "border-ink/15 bg-white text-ink hover:bg-mist"}`}>
        {option.label}
      </button>)}
    </div>
  </div>;
}
