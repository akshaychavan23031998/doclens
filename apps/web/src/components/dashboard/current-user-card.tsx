"use client";

import {
  CircleCheck,
  CircleX,
  LoaderCircle,
} from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import {
  useCurrentUserQuery,
} from "@/lib/queries/auth";

export function CurrentUserCard() {
  const userQuery =
    useCurrentUserQuery();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">
          Backend connection
        </CardTitle>

        <CardDescription>
          Confirms that the browser session
          can authenticate against the
          DocLens Express API.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {userQuery.isPending ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" />

            Verifying API session...
          </div>
        ) : userQuery.isError ? (
          <div className="flex items-start gap-2 text-sm text-destructive">
            <CircleX className="mt-0.5 size-4 shrink-0" />

            <span>
              {
                userQuery.error
                  .message
              }
            </span>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <CircleCheck className="size-4" />

              API authentication verified
            </div>

            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">
                  User ID
                </dt>

                <dd className="break-all font-mono text-xs">
                  {
                    userQuery.data
                      .id
                  }
                </dd>
              </div>

              <div>
                <dt className="text-muted-foreground">
                  Email
                </dt>

                <dd>
                  {userQuery.data
                    .email ??
                    "Not provided"}
                </dd>
              </div>
            </dl>
          </div>
        )}
      </CardContent>
    </Card>
  );
}