import { privacyCopy } from "../../content/privacy";
import type { RetentionDays } from "../../lib/privacy/retention";

export function RetentionOptions({ name, value, onChange, disabled, variant = "settings" }: {
  name: string;
  value: RetentionDays;
  onChange: (days: RetentionDays) => void;
  disabled?: boolean;
  variant?: "settings" | "consent";
}) {
  return (
    <fieldset disabled={disabled} className="flex flex-col gap-2">
      <legend className="mb-2 text-base font-semibold text-ink">{privacyCopy.retention.legend}</legend>
      {privacyCopy.retention.options.map((option) => {
        const checked = option.days === value;
        return (
          <label
            key={option.days}
            className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl border px-4 py-2 text-base text-ink transition-colors ${
              checked ? "border-azure bg-white" : "border-ink/15 hover:bg-white"
            }`}
          >
            <input
              type="radio"
              name={name}
              value={option.days}
              checked={checked}
              onChange={() => onChange(option.days)}
              className="size-5 shrink-0 accent-azure"
            />
            {variant === "consent" ? (option.consentLabel ?? option.label) : option.label}
          </label>
        );
      })}
    </fieldset>
  );
}
