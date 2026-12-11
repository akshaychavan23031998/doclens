import type {
  DocumentDto,
  DocumentVersionDto,
} from "@doclens/contracts";

import {
  cn,
} from "@/lib/utils";

type Status =
  | DocumentDto["status"]
  | DocumentVersionDto["status"];

interface DocumentStatusBadgeProps {
  status: Status;
}

const statusStyles: Record<
  Status,
  string
> = {
  PENDING_UPLOAD:
    "border-amber-200 bg-amber-50 text-amber-700",

  UPLOADED:
    "border-blue-200 bg-blue-50 text-blue-700",

  PROCESSING:
    "border-violet-200 bg-violet-50 text-violet-700",

  READY:
    "border-emerald-200 bg-emerald-50 text-emerald-700",

  FAILED:
    "border-red-200 bg-red-50 text-red-700",

  SUPERSEDED:
    "border-neutral-200 bg-neutral-100 text-neutral-600",

  DELETING:
    "border-orange-200 bg-orange-50 text-orange-700",

  DELETED:
    "border-neutral-200 bg-neutral-100 text-neutral-500",
};

function formatStatus(
  status: Status,
): string {
  return status
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(
      /\b\w/g,
      (character) =>
        character.toUpperCase(),
    );
}

export function DocumentStatusBadge({
  status,
}: DocumentStatusBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full border px-2.5 py-1 text-xs font-medium",
        statusStyles[status],
      )}
    >
      {formatStatus(status)}
    </span>
  );
}