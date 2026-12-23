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
  activated?: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="m-0.5 rounded-lg">
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-pressed={activated}
        disabled={disabled}
        onClick={onClick}
        className={`rounded-lg grid size-9 place-items-center border border-transparent transition disabled:cursor-not-allowed disabled:opacity-50 ${activated ? "bg-white text-indigo-700 shadow-sm ring-1 ring-indigo-300" : "text-neutral-600 hover:bg-white/70 hover:text-neutral-950"}`}
      >
        {icon}
      </button>
    </div>
  );
}
