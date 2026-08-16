import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import "./styles.css";

export const metadata: Metadata = {
  title: "Data Science Use-Case Advisor",
  description: "Evidence-backed, recommendation-only Data Science guidance.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <Link
            className="brand"
            href="/"
            aria-label="Data Science Use-Case Advisor home"
          >
            <span className="brand-mark" aria-hidden="true">
              DS
            </span>
            <span>Use-Case Advisor</span>
          </Link>
          <span className="boundary-label">Recommendation only</span>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
