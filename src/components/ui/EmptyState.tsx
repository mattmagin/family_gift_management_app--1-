import { ReactNode } from "react";

interface EmptyStateProps {
  icon?: string | ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="text-center py-8">
      {icon && (
        <div className="text-gray-400 dark:text-gray-500 text-4xl mb-4">
          {typeof icon === "string" ? icon : icon}
        </div>
      )}
      <p className="text-gray-600 dark:text-gray-400 mb-2">{title}</p>
      {description && (
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

