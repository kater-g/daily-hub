import { Children, type ReactNode } from "react";
import { useDashboardLayout } from "@/hooks/use-dashboard-layout";

export function DashBoardGrid({ children }: { children: ReactNode }) {
  const gridRef = useDashboardLayout();
  return (
    <div ref={gridRef} className="dashboard-grid">
      {Children.map(children, (tile) => (
        <div className="dashboard-slot">{tile}</div>
      ))}
    </div>
  );
}
