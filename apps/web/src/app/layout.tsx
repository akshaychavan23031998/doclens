import type {
  Metadata,
} from "next";

import type {
  ReactNode,
} from "react";

import {
  QueryProvider,
} from "@/components/providers/query-provider";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default:
      "DocLens - Source-Grounded Document Intelligence",

    template:
      "%s | DocLens - Source-Grounded Document Intelligence",
  },

  description:
    "Private, source-grounded document intelligence.",
};

interface RootLayoutProps {
  children: ReactNode;
}

export default function RootLayout({
  children,
}: RootLayoutProps) {
  return (
    <html lang="en">
      <body>
        <QueryProvider>
          {children}
        </QueryProvider>
      </body>
    </html>
  );
}