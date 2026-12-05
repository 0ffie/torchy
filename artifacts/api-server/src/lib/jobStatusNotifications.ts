import { eq } from "drizzle-orm";
import { db, businesses, type jobs } from "@workspace/db";
import { insertNotification, type NotificationType } from "./notifications";
import { sendPushToUser } from "./push";
import { logger } from "./logger";

type JobRow = typeof jobs.$inferSelect;

export type JobStatusKey =
  | "pending"
  | "accepted"
  | "scheduled"
  | "provider_on_the_way"
  | "provider_arrived"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "rejected";

type Copy = { title: string; body: string };

export const JOB_STATUS_COPY: Record<JobStatusKey, { customer: Copy; provider: Copy }> = {
  pending: {
    customer: { title: "Job Request Submitted", body: "Your service request has been submitted and is awaiting a provider's response." },
    provider: { title: "New Job Pending", body: "A job request is awaiting your response." },
  },
  accepted: {
    customer: { title: "Request Accepted!", body: "Your service request has been accepted by the provider." },
    provider: { title: "Job Accepted", body: "You have successfully accepted this service request." },
  },
  scheduled: {
    customer: { title: "Job Scheduled", body: "Your service has been scheduled. Check the app for the appointment details." },
    provider: { title: "Job Scheduled", body: "This job has been scheduled. Check the app for the appointment details." },
  },
  in_progress: {
    customer: { title: "Service In Progress", body: "Your provider has started working on your job." },
    provider: { title: "Job In Progress", body: "Your service job is now marked as in progress." },
  },
  provider_on_the_way: {
    customer: { title: "Provider On the Way!", body: "Your service provider is heading to your location." },
    provider: { title: "You're On the Way", body: "Your job status has been updated to Provider On the Way." },
  },
  provider_arrived: {
    customer: { title: "Provider Has Arrived!", body: "Your service provider has arrived at your location." },
    provider: { title: "Arrival Confirmed", body: "Your arrival has been recorded successfully." },
  },
  completed: {
    customer: { title: "Job Completed!", body: "Your service request has been marked as completed. Thank you for choosing Torchy!" },
    provider: { title: "Job Completed!", body: "Your service job has been successfully marked as completed." },
  },
  cancelled: {
    customer: { title: "Job Cancelled", body: "Your service request has been cancelled." },
    provider: { title: "Job Cancelled", body: "This service job has been cancelled." },
  },
  rejected: {
    customer: { title: "Request Rejected", body: "Unfortunately, your service request has been rejected. You can explore other available providers." },
    provider: { title: "Request Rejected", body: "You have rejected this service request." },
  },
};

/** Tracking statuses set through PATCH /jobs/:id/status, mapped to their notification. */
export const DB_STATUS_TO_NOTIFICATION: Partial<Record<JobRow["status"], JobStatusKey>> = {
  provider_on_the_way: "provider_on_the_way",
  arrived: "provider_arrived",
  in_progress: "in_progress",
  completed: "completed",
  cancelled: "cancelled",
};

function notificationType(status: JobStatusKey): NotificationType {
  if (status === "completed") return "job_completed";
  if (status === "scheduled") return "job_scheduled";
  return "job_update";
}

/**
 * Notifies the customer and the assigned provider that a job's status changed.
 * Call only after the status change has been committed, with the updated row.
 *
 * The dedupe key includes the row's updatedAt, which every successful change
 * rewrites: a retry of the same change inserts nothing and pushes nothing, while
 * a later change to the same status (e.g. re-scheduling) still notifies. Never throws.
 */
export async function notifyJobStatusChange(job: JobRow, status: JobStatusKey): Promise<void> {
  try {
    const [business] = await db
      .select({ ownerId: businesses.ownerId })
      .from(businesses)
      .where(eq(businesses.id, job.businessId))
      .limit(1);

    const recipients: { userId: number; role: "customer" | "provider" }[] = [
      { userId: job.customerId, role: "customer" },
    ];
    if (business) recipients.push({ userId: business.ownerId, role: "provider" });

    const type = notificationType(status);
    const jobId = job.id.toString();
    const requestId = job.requestId.toString();
    const changeId = job.updatedAt.getTime();

    await Promise.all(
      recipients.map(async ({ userId, role }) => {
        const { title, body } = JOB_STATUS_COPY[status][role];
        const data = { jobId, requestId, status };
        const notificationId = await insertNotification(
          userId,
          type,
          title,
          body,
          data,
          `job:${jobId}:${status}:${changeId}:${userId}`,
        );
        if (notificationId === null) return; // Already notified for this change.

        // Push delivery is best-effort and must never delay or fail the API response.
        void sendPushToUser(
          userId,
          title,
          body,
          { ...data, type, role, notificationId: notificationId.toString() },
          `job-${jobId}-${status}`,
        );
      }),
    );
  } catch (err) {
    logger.warn({ err, jobId: job.id, status }, "Failed to send job status notification");
  }
}
