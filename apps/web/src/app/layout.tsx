import "@/styles/globals.css";

import type { Metadata } from "next";
import { notoSansKr } from "@insurance/ui/font";
import { AppProviders } from "@/providers/appProviders";

export const metadata: Metadata = {
  title: "보험 고객 관리",
  description: "보험 설계사용 고객 관리",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="ko"
      className={`${notoSansKr.variable} font-sans`}
      suppressHydrationWarning
    >
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
