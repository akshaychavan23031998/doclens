import type {
  ReactNode,
} from "react";

import {
  redirect,
} from "next/navigation";

import {
  FileText,
  ShieldCheck,
} from "lucide-react";

import {
  createClient,
} from "@/lib/supabase/server";

interface AuthLayoutProps {
  children: ReactNode;
}

export default async function AuthLayout({
  children,
}: AuthLayoutProps) {
  const supabase =
    await createClient();

  const {
    data: {
      user,
    },
  } =
    await supabase.auth.getUser();

  if (user) {
    redirect("/app");
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="hidden border-r bg-neutral-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-white text-neutral-950">
            <FileText className="size-5" />
          </div>

          <span className="text-xl font-semibold">
            DocLens
          </span>
        </div>

        <div className="max-w-lg space-y-5">
          <h1 className="text-4xl font-semibold leading-tight">
            Ask your documents.
            Get answers grounded in
            evidence.
          </h1>

          <p className="text-neutral-300">
            Private document chat with
            source-aware answers and
            citations.
          </p>
        </div>

        <div className="flex items-center gap-2 text-sm text-neutral-400">
          <ShieldCheck className="size-4" />

          <span>
            Tenant-isolated by design
          </span>
        </div>
      </section>

      <section className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          {children}
        </div>
      </section>
    </main>
  );
}