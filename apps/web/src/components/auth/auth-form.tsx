"use client";

import {
  zodResolver,
} from "@hookform/resolvers/zod";

import Link from "next/link";

import {
  useRouter,
} from "next/navigation";

import {
  useState,
} from "react";

import {
  useForm,
} from "react-hook-form";

import {
  LoaderCircle,
} from "lucide-react";

import {
  Button,
} from "@/components/ui/button";

import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import {
  Input,
} from "@/components/ui/input";

import {
  Label,
} from "@/components/ui/label";

import {
  createClient,
} from "@/lib/supabase/client";

import {
  authFormSchema,
  type AuthFormValues,
} from "@/lib/validation/auth";

type AuthMode =
  | "sign-in"
  | "sign-up";

interface AuthFormProps {
  mode: AuthMode;
}

export function AuthForm({
  mode,
}: AuthFormProps) {
  const router =
    useRouter();

  const [serverError, setServerError] =
    useState<string | null>(null);

  const [successMessage, setSuccessMessage] =
    useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: {
      errors,
      isSubmitting,
    },
  } =
    useForm<AuthFormValues>({
      resolver:
        zodResolver(authFormSchema),

      defaultValues: {
        email: "",
        password: "",
      },
    });

  const isSignIn =
    mode === "sign-in";

  async function onSubmit(
    values: AuthFormValues,
  ) {
    setServerError(null);
    setSuccessMessage(null);

    const supabase =
      createClient();

    if (isSignIn) {
      const {
        error,
      } =
        await supabase.auth
          .signInWithPassword({
            email: values.email,
            password:
              values.password,
          });

      if (error) {
        setServerError(
          error.message,
        );

        return;
      }

      router.replace("/app");
      router.refresh();

      return;
    }

    const confirmationRedirectUrl =
      `${window.location.origin}/auth/callback`;

    const {
      data,
      error,
    } =
      await supabase.auth.signUp({
        email: values.email,
        password:
          values.password,

        options: {
          emailRedirectTo:
            confirmationRedirectUrl,
        },
      });

    if (error) {
      setServerError(
        error.message,
      );

      return;
    }

    if (!data.session) {
      setSuccessMessage(
        "Account created. Check your email to confirm your account.",
      );

      return;
    }

    router.replace("/app");
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {isSignIn
            ? "Welcome back"
            : "Create your account"}
        </CardTitle>

        <CardDescription>
          {isSignIn
            ? "Sign in to access your private documents."
            : "Create an account to start chatting with your documents."}
        </CardDescription>
      </CardHeader>

      <form
        onSubmit={
          handleSubmit(onSubmit)
        }
      >
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="email">
              Email
            </Label>

            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              {...register("email")}
            />

            {errors.email ? (
              <p className="text-sm text-destructive">
                {
                  errors.email
                    .message
                }
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">
              Password
            </Label>

            <Input
              id="password"
              type="password"
              autoComplete={
                isSignIn
                  ? "current-password"
                  : "new-password"
              }
              {...register(
                "password",
              )}
            />

            {errors.password ? (
              <p className="text-sm text-destructive">
                {
                  errors.password
                    .message
                }
              </p>
            ) : null}
          </div>

          {serverError ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
            >
              {serverError}
            </div>
          ) : null}

          {successMessage ? (
            <div className="rounded-md border bg-muted p-3 text-sm">
              {successMessage}
            </div>
          ) : null}

          <Button
            className="w-full"
            type="submit"
            disabled={
              isSubmitting
            }
          >
            {isSubmitting ? (
              <>
                <LoaderCircle className="size-4 animate-spin" />

                Please wait
              </>
            ) : isSignIn ? (
              "Sign in"
            ) : (
              "Create account"
            )}
          </Button>
        </CardContent>
      </form>

      <CardFooter className="justify-center text-sm text-muted-foreground">
        {isSignIn ? (
          <p>
            No account?{" "}
            <Link
              href="/signup"
              className="font-medium text-foreground underline underline-offset-4"
            >
              Sign up
            </Link>
          </p>
        ) : (
          <p>
            Already registered?{" "}
            <Link
              href="/login"
              className="font-medium text-foreground underline underline-offset-4"
            >
              Sign in
            </Link>
          </p>
        )}
      </CardFooter>
    </Card>
  );
}