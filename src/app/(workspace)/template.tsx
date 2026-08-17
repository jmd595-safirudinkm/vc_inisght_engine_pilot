import type { ReactNode } from "react";

import "./workspace.css";

export default function WorkspaceTemplate({
  children,
}: Readonly<{ children: ReactNode }>) {
  return children;
}
