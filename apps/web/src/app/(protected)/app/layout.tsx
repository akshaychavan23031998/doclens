import type {
  ReactNode,
} from "react";

import {
  redirect,
} from "next/navigation";

import {
  AppShell,
} from "@/components/layout/app-shell";

import {
  createClient,
} from "@/lib/supabase/server";

interface ProtectedLayoutProps {
  children: ReactNode;
}

export default async function ProtectedLayout({
  children,
}: ProtectedLayoutProps) {
  const supabase =
    await createClient();

  const {
    data: {
      user,
    },
  } =
    await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <AppShell
      email={
        user.email ?? null
      }
    >
      {children}
    </AppShell>
  );
}