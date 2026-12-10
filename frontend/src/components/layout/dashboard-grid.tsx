import type { ReactNode } from "react";

export function DashBoardGrid({ children }: { children: ReactNode }) {
  return <div className="dashboard-grid">{children}</div>;
}
