interface StepIndicatorProps {
  currentStep: number;
  totalSteps: number;
  steps: Array<{ label: string; shortLabel?: string }>;
  isEditing?: boolean;
}

export function StepIndicator({ currentStep, totalSteps, steps, isEditing }: StepIndicatorProps) {
  return (
    <div className="flex items-center justify-center gap-2 mb-6">
      {steps.map((step, index) => {
        const stepNumber = index + 1;
        const isActive = currentStep >= stepNumber;
        const isLast = index === steps.length - 1;

        return (
          <div key={index} className="flex items-center">
            <div className={`flex items-center ${isActive ? "text-primary" : "text-gray-400"}`}>
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center ${
                  isActive
                    ? "bg-primary text-white"
                    : "bg-gray-200 dark:bg-slate-700 text-gray-500"
                }`}
              >
                {stepNumber}
              </div>
              <span className={`ml-2 text-xs sm:text-sm font-medium ${step.shortLabel ? "hidden sm:inline" : ""}`}>
                {step.shortLabel || step.label}
              </span>
            </div>
            {!isLast && (
              <div
                className={`h-1 w-12 ${
                  currentStep > stepNumber ? "bg-primary" : "bg-gray-200 dark:bg-slate-700"
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}


