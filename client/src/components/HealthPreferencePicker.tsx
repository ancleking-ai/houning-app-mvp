import { HEALTH_TAG_OPTIONS } from "../types/api";

export { formatHealthTags } from "../utils/healthTags";

interface HealthPreferencePickerProps {
  value: string[];
  onChange: (value: string[]) => void;
  disabled?: boolean;
}

export default function HealthPreferencePicker({
  value,
  onChange,
  disabled = false,
}: HealthPreferencePickerProps) {
  const toggle = (tag: string) => {
    if (disabled) return;
    onChange(value.includes(tag) ? value.filter((item) => item !== tag) : [...value, tag]);
  };

  return (
    <div className="flex flex-wrap justify-center gap-2">
      {HEALTH_TAG_OPTIONS.map((tag) => {
        const selected = value.includes(tag);
        return (
          <button
            key={tag}
            type="button"
            disabled={disabled}
            onClick={() => toggle(tag)}
            className={[
              "min-h-[36px] rounded-md px-4 text-wx-sm font-medium",
              selected
                ? "bg-pdd-red text-white"
                : "bg-[#f7f7f7] text-wx-text ring-1 ring-wx-border",
              disabled ? "opacity-60" : "active:opacity-80",
            ].join(" ")}
          >
            {tag}
          </button>
        );
      })}
    </div>
  );
}
