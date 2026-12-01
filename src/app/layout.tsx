import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "ChiSquareX Lead Intake" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
