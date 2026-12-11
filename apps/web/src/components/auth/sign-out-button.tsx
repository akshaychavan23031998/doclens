"use client";

import {
  LogOut,
} from "lucide-react";

import {
  useRouter,
} from "next/navigation";

import {
  useState,
} from "react";

import {
  Button,
} from "@/components/ui/button";

import {
  createClient,
} from "@/lib/supabase/client";

export function SignOutButton() {
  const router =
    useRouter();

  const [
    isSigningOut,
    setIsSigningOut,
  ] =
    useState(false);

  async function handleSignOut() {
    setIsSigningOut(true);

    const supabase =
      createClient();

    await supabase.auth.signOut();

    router.replace("/login");
    router.refresh();
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={isSigningOut}
      onClick={handleSignOut}
    >
      <LogOut className="size-4" />

      {isSigningOut
        ? "Signing out..."
        : "Sign out"}
    </Button>
  );
}