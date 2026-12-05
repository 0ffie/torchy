import type { Href } from "expo-router";

/**
 * Where a notification (in-app list or push tap) should take the user.
 * Shared so in-app taps and push taps from a backgrounded/terminated app agree.
 */
export function notificationRoute(
  type: string | undefined,
  data: Record<string, unknown> | null | undefined,
  role: "customer" | "business" | string | undefined,
): Href | null {
  const jobId = typeof data?.jobId === "string" ? data.jobId : undefined;
  const requestId = typeof data?.requestId === "string" ? data.requestId : undefined;

  if (type === "new_message") {
    return jobId ? ({ pathname: "/chat", params: { jobId } } as Href) : null;
  }

  if (role === "business") {
    if (type === "offer_rejected" || type === "request_update") return "/business/requests" as Href;
    return jobId ? ({ pathname: "/business/jobs", params: { jobId } } as Href) : null;
  }

  if (type === "request_update") {
    return requestId ? ({ pathname: "/request-status", params: { requestId } } as Href) : null;
  }
  if (type === "new_offer") {
    return requestId ? ({ pathname: "/offers", params: { requestId } } as Href) : null;
  }
  return jobId ? ({ pathname: "/tracking", params: { jobId } } as Href) : null;
}
