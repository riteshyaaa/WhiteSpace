import { ReactNode } from "react";

export function IconButton({
  icon,
  label,
  onClick,
  activated,
  disabled = false,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  activated: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="m-1.5 rounded-lg">
      <button
        type="button"
        aria-label={label}
        title={label}
        disabled={disabled}
        onClick={onClick}
        className={`rounded-lg border border-transparent p-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${activated ? "border-neutral-300 bg-white text-indigo-700 shadow-sm" : "text-neutral-600 hover:bg-neutral-300/70 hover:text-neutral-950"}`}
      >
        {icon}
      </button>
    </div>
  );
}
