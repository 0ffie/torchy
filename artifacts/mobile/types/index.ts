export type ServiceCategory =
  | "Plumbing"
  | "Electrical"
  | "Cleaning"
  | "Car Repair"
  | "AC Repair"
  | "Moving"
  | "General";

/**
 * The seven customer-facing statuses. The server derives them (`displayStatus`)
 * from the separate request, offer and job workflows; the app never computes them.
 */
export type CustomerStatus =
  | "pending"
  | "accepted"
  | "scheduled"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "rejected";

export type JobStatus = CustomerStatus;

export type Urgency = "low" | "medium" | "high" | "emergency";

export interface Provider {
  id: string;
  name: string;
  avatar?: string;
  initials: string;
  rating: number;
  reviewCount: number;
  isVerified: boolean;
  distance: string;
  category: ServiceCategory;
}

export interface MockOffer {
  id: string;
  provider: Provider;
  price: number;
  currency: string;
  etaMinutes: number;
  message: string;
  included: string[];
  isBestMatch?: boolean;
  requestId: string;
}

export interface MockJob {
  id: string;
  serviceType: ServiceCategory;
  provider: Provider;
  status: JobStatus;
  price: number;
  currency: string;
  date: string;
  time: string;
  summary: string;
  requestId?: string;
  offerId?: string;
  jobId?: string;
}

export interface MockMessage {
  id: string;
  provider: Provider;
  lastMessage: string;
  timestamp: string;
  unreadCount: number;
  serviceCategory: ServiceCategory;
}

export interface ChatEntry {
  id: string;
  role: "user" | "provider";
  content: string;
  timestamp: string;
}

export interface Service {
  id: string;
  name: ServiceCategory;
  icon: string;
  color: string;
  bgColor: string;
}
