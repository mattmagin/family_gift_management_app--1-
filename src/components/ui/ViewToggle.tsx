interface ViewToggleProps {
  viewMode: "list" | "grid";
  onViewModeChange: (mode: "list" | "grid") => void;
}

export function ViewToggle({ viewMode, onViewModeChange }: ViewToggleProps) {
  return (
    <div className="flex justify-end mb-4">
      <div className="flex items-center gap-0.5 border border-gray-300 dark:border-slate-600 rounded-full p-1">
        <button
          onClick={() => onViewModeChange("list")}
          className={`px-3 sm:px-4 py-2 rounded-full text-sm font-medium transition-colors ${
            viewMode === "list"
              ? "bg-primary text-white"
              : "text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-700"
          }`}
          aria-label="List view"
        >
          ☰ <span className="hidden sm:inline">List</span>
        </button>
        <button
          onClick={() => onViewModeChange("grid")}
          className={`px-3 sm:px-4 py-2 rounded-full text-sm font-medium transition-colors ${
            viewMode === "grid"
              ? "bg-primary text-white"
              : "text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-700"
          }`}
          aria-label="Grid view"
        >
          ⊞ <span className="hidden sm:inline">Grid</span>
        </button>
      </div>
    </div>
  );
}


