import { FirestoreId } from "../../lib/firestore";
import { Label } from "./Label";

interface Family {
  id: FirestoreId;
  name: string;
}

interface FamilySelectionProps {
  families: Family[];
  selectedFamilies: FirestoreId[];
  onToggle: (familyId: FirestoreId) => void;
  showError?: boolean;
}

export function FamilySelection({
  families,
  selectedFamilies,
  onToggle,
  showError = false,
}: FamilySelectionProps) {
  if (!families || families.length === 0) return null;

  return (
    <div>
      <Label>Share with families *</Label>
      <div className="space-y-2 max-h-32 overflow-y-auto border border-gray-300 dark:border-slate-600 rounded-lg p-3 dark:bg-slate-800">
        {families.map((family) => (
          <label key={family.id} className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={selectedFamilies.includes(family.id)}
              onChange={() => onToggle(family.id)}
              className="rounded border-gray-300 dark:border-slate-600 text-primary focus:ring-primary"
            />
            <span className="text-sm dark:text-slate-100">{family.name}</span>
          </label>
        ))}
      </div>
      {showError && selectedFamilies.length === 0 && (
        <p className="text-red-500 dark:text-red-400 text-sm mt-1">Please select at least one family</p>
      )}
      <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Select which families can see this gift</p>
    </div>
  );
}


