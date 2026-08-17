import type { ReactNode } from "react";

import "../(workspace)/workspace.css";

export default function AuthTemplate({
  children,
}: Readonly<{ children: ReactNode }>) {
  return children;
}
