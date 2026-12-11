import Link from "next/link";

import type {
  ReactNode,
} from "react";

import {
  FileText,
  MessageSquare,
  ShieldCheck,
} from "lucide-react";

import {
  SignOutButton,
} from "@/components/auth/sign-out-button";

interface AppShellProps {
  email: string | null;
  children: ReactNode;
}

export function AppShell({
  email,
  children,
}: AppShellProps) {
  return (
    <div className="min-h-screen bg-muted/30">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/app"
            className="flex items-center gap-3 font-semibold"
          >
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <FileText className="size-4" />
            </span>

            DocLens
          </Link>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-xs text-muted-foreground">
                Signed in as
              </p>

              <p className="max-w-56 truncate text-sm font-medium">
                {email ??
                  "Authenticated user"}
              </p>
            </div>

            <SignOutButton />
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl md:grid-cols-[220px_1fr]">
        <aside className="hidden min-h-[calc(100vh-4rem)] border-r bg-background p-4 md:block">
          <nav className="space-y-1">
            <Link
              href="/app"
              className="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium hover:bg-muted"
            >
              <FileText className="size-4" />

              Documents
            </Link>

            <Link
              href="/app/conversations"
              className="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium hover:bg-muted"
            >
              <MessageSquare className="size-4" />

              Conversations
            </Link>
          </nav>

          <div className="mt-8 rounded-lg border bg-muted/50 p-3">
            <div className="flex gap-2">
              <ShieldCheck className="mt-0.5 size-4 shrink-0" />

              <p className="text-xs leading-5 text-muted-foreground">
                Documents and conversations
                are authenticated with your
                Supabase session and remain
                tenant-scoped by the API.
              </p>
            </div>
          </div>
        </aside>

        <main className="min-w-0 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}