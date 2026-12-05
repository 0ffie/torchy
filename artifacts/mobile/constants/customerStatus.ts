import type { Feather } from "@expo/vector-icons";
import type { CustomerStatus } from "@/types";
import type { Translations } from "@/i18n/en";

export const CUSTOMER_STATUS_STYLE: Record<
  CustomerStatus,
  { color: string; bg: string; icon: keyof typeof Feather.glyphMap }
> = {
  pending: { color: "#FFB020", bg: "#FFF8EC", icon: "inbox" },
  accepted: { color: "#FF5A1F", bg: "#FFF0EB", icon: "check-circle" },
  scheduled: { color: "#8B5CF6", bg: "#F5F3FF", icon: "calendar" },
  in_progress: { color: "#246BFD", bg: "#EEF4FF", icon: "clock" },
  completed: { color: "#22C55E", bg: "#F0FDF4", icon: "check-circle" },
  cancelled: { color: "#8A94A6", bg: "#F0F2F5", icon: "x-circle" },
  rejected: { color: "#EF4444", bg: "#FEF2F2", icon: "slash" },
};

// Neutral fallback for responses from an older server that has no displayStatus yet.
const NEUTRAL_STYLE = { color: "#8A94A6", bg: "#F0F2F5", icon: "help-circle" as const };

export function customerStatusStyle(status: string | undefined) {
  return CUSTOMER_STATUS_STYLE[status as CustomerStatus] ?? NEUTRAL_STYLE;
}

export function customerStatusLabel(t: Translations, status: string | undefined): string {
  return t.jobFlow.customerStatus[status as CustomerStatus] ?? status ?? "";
}

// Statuses in which the customer may cancel without the provider's approval.
export const FREE_CANCEL_STATUSES: CustomerStatus[] = ["pending", "accepted", "scheduled"];

/** Furthest progress step a job reached, used to draw the timeline once it is Cancelled or Rejected. */
export function jobReachedStatus(job: {
  displayStatus?: CustomerStatus;
  cancellationStatus?: string;
  scheduleConfirmedAt?: string | null;
}): CustomerStatus {
  if (job.displayStatus === "rejected") return "pending";
  // An approved customer cancellation only happens once work is under way.
  if (job.cancellationStatus === "approved") return "in_progress";
  return job.scheduleConfirmedAt ? "scheduled" : "accepted";
}
