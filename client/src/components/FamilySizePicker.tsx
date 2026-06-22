interface FamilySizePickerProps {
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}

export default function FamilySizePicker({
  value,
  onChange,
  disabled = false,
}: FamilySizePickerProps) {
  const atMin = value <= 1;
  const atMax = value >= 8;

  const btnClass = (inactive: boolean) =>
    [
      "flex h-11 w-11 items-center justify-center rounded-full text-2xl font-medium",
      inactive ? "bg-[#f0f0f0] text-wx-secondary" : "bg-pdd-pink text-pdd-red active:bg-pdd-pink",
      disabled || inactive ? "opacity-50" : "",
    ].join(" ");

  return (
    <div className="flex items-center justify-center gap-8">
      <button
        type="button"
        onClick={() => !atMin && onChange(value - 1)}
        disabled={disabled || atMin}
        className={btnClass(atMin)}
        aria-label="减少人数"
      >
        −
      </button>
      <span className="min-w-[3rem] text-center text-3xl font-semibold text-wx-text">{value}</span>
      <button
        type="button"
        onClick={() => !atMax && onChange(value + 1)}
        disabled={disabled || atMax}
        className={btnClass(atMax)}
        aria-label="增加人数"
      >
        +
      </button>
    </div>
  );
}
