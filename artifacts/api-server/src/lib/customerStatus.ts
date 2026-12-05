import type { jobs, serviceRequests } from "@workspace/db";

/**
 * The seven statuses customers see. Derived from the stored request, offer and
 * job statuses — never stored — so the three workflows keep their own values.
 */
export const CUSTOMER_STATUSES = [
  "pending",
  "accepted",
  "scheduled",
  "in_progress",
  "completed",
  "cancelled",
  "rejected",
] as const;

export type CustomerStatus = (typeof CUSTOMER_STATUSES)[number];

type JobStatusFields = Pick<
  typeof jobs.$inferSelect,
  "status" | "scheduledDate" | "scheduledTime" | "scheduleConfirmedAt"
>;

export const ACTIVE_JOB_STATUSES = [
  "waiting",
  "accepted",
  "provider_on_the_way",
  "arrived",
  "in_progress",
] as const;

// Statuses before the provider sets off; the customer may cancel freely in this window.
export const PRE_SERVICE_JOB_STATUSES = ["waiting", "accepted"] as const;

export function isScheduleConfirmed(job: JobStatusFields): boolean {
  return Boolean(job.scheduledDate && job.scheduledTime && job.scheduleConfirmedAt);
}

export function jobCustomerStatus(job: JobStatusFields): CustomerStatus {
  switch (job.status) {
    case "completed":
      return "completed";
    case "cancelled":
      return "cancelled";
    case "declined":
      return "rejected";
    case "waiting":
      // The customer chose this provider's offer; it is Pending until the provider accepts or declines.
      return "pending";
    case "provider_on_the_way":
    case "arrived":
    case "in_progress":
      return "in_progress";
    default:
      // Provider acceptance alone is "accepted"; only a confirmed date AND time is "scheduled".
      return isScheduleConfirmed(job) ? "scheduled" : "accepted";
  }
}

export function requestCustomerStatus(
  request: Pick<typeof serviceRequests.$inferSelect, "status">,
  offerStatuses: string[],
  job: JobStatusFields | null,
): CustomerStatus {
  if (job) return jobCustomerStatus(job);

  switch (request.status) {
    case "open":
    case "receiving_offers":
      // Individual offer rejections never change the request; it stays open to other providers.
      return "pending";
    case "accepted":
      return "accepted";
    case "in_progress":
      return "in_progress";
    case "completed":
      return "completed";
    case "cancelled":
      return "cancelled";
    case "expired":
      // Fully rejected: no further responses are possible and every offer received was rejected.
      return offerStatuses.length > 0 && offerStatuses.every((s) => s === "rejected")
        ? "rejected"
        : "cancelled";
    default:
      return "pending";
  }
}
