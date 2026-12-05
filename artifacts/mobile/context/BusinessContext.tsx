import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useAuth } from "./AuthContext";
import { buildApiClient } from "@/lib/api";
import type { ServiceRequest } from "./TorchyContext";
import type { CustomerStatus } from "@/types";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface BusinessProfile {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  tagline?: string | null;
  yearsExperience?: number | null;
  website?: string | null;
  photosUrls?: string[] | null;
  serviceArea?: string | null;
  categories?: string[];

  serviceRadiusKm: number;
  lat?: number | null;
  lng?: number | null;
  createdAt: string;
  phone?: string;
  email?: string;
  city?: string;
  country?: string;
  isAvailable?: boolean;
  verificationStatus?: "unverified" | "pending" | "verified";
  currency?: string;
  workingHours?: Record<string, string> | null;
}

/** Tracking stage the provider drives; customers see the derived `displayStatus`. */
export type JobStatus =
  | "pending"
  | "on_the_way"
  | "arrived"
  | "in_progress"
  | "completed"
  | "cancelled";

export const JOB_STATUS_LABELS: Record<JobStatus, string> = {
  pending: "Pending",
  on_the_way: "On The Way",
  arrived: "Arrived",
  in_progress: "In Progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const VALID_NEXT_STATUSES: Record<JobStatus, JobStatus[]> = {
  pending: ["on_the_way", "cancelled"],
  on_the_way: ["arrived", "cancelled"],
  arrived: ["in_progress", "cancelled"],
  in_progress: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

export interface BusinessJob {
  id: string;
  businessId: string;
  requestId: string;
  offerId: string;
  customerName: string;
  businessName?: string;
  title: string;
  category: string;
  price: number;
  currency: string;
  status: JobStatus;
  displayStatus?: CustomerStatus;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  scheduleConfirmedAt?: string | null;
  cancellationStatus?: "none" | "requested" | "approved" | "rejected";
  cancellationReason?: string | null;
  isPaid: boolean;
  completedAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface SentOffer {
  id: string;
  businessId: string;
  requestId: string;
  price: number;
  currency: string;
  arrivalMinutes: number;
  message: string;
  services: string[];
  status: "pending" | "accepted" | "declined";
  createdAt: string;
}

export interface BusinessNotification {
  id: string;
  businessId: string;
  type:
    | "new_request"
    | "offer_accepted"
    | "new_message"
    | "payment_received"
    | "verification";
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
  relatedId?: string;
}

// ─── Stats / Earnings types ───────────────────────────────────────────────────

export interface DashboardStats {
  activeJobs: number;
  pendingRequests: number;
  totalEarnings: number;
  currency: string;
  unreadMessages: number;
}

export interface EarningEntry {
  jobId: string;
  customerName: string;
  serviceType: string;
  amount: number;
  currency: string;
  paymentStatus: "pending" | "paid" | "failed" | "refunded";
  paymentMethod?: "cash" | "tap" | "apple_pay" | "card" | "google_pay" | null;
  completedAt: string;
}

// ─── Context interface ────────────────────────────────────────────────────────

interface BusinessContextValue {
  ownerId: string | null;
  business: BusinessProfile | null;
  jobs: BusinessJob[];
  sentOffers: SentOffer[];
  matchingRequests: ServiceRequest[];
  declinedRequestIds: Set<string>;
  notifications: BusinessNotification[];
  isLoading: boolean;
  dashboardStats: DashboardStats | null;
  earnings: EarningEntry[];
  createBusiness: (
    data: Omit<
      BusinessProfile,
      "id" | "ownerId" | "createdAt"
    >
  ) => Promise<void>;
  updateBusiness: (data: Partial<BusinessProfile>) => Promise<void>;
  sendOffer: (
    requestId: string,
    offer: {
      price: number;
      arrivalMinutes: number;
      message: string;
      services: string[];
    },
    requestTitle: string
  ) => Promise<void>;
  declineRequest: (requestId: string) => Promise<void>;
  updateJobStatus: (jobId: string, status: JobStatus) => Promise<void>;
  proposeJobSchedule: (jobId: string, date: string, time: string) => Promise<void>;
  respondToCancellation: (jobId: string, approve: boolean) => Promise<void>;
  respondToJob: (jobId: string, accept: boolean) => Promise<void>;
  markJobPaid: (jobId: string) => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  getMatchingRequests: (allRequests: ServiceRequest[]) => ServiceRequest[];
  getWeeklyEarnings: () => { total: number; byDay: number[]; currency: string };
  getMonthlyEarnings: () => { total: number; currency: string };
  getWeeklyChange: () => string;
  unreadNotificationCount: number;
  activeJobCount: number;
  newRequestCount: (allRequests: ServiceRequest[]) => number;
  refreshJobs: () => Promise<void>;
  refreshMatchingRequests: () => Promise<void>;
  refreshBusiness: () => Promise<BusinessProfile | null>;
  refreshStats: () => Promise<void>;
}

const BusinessContext = createContext<BusinessContextValue | null>(null);

// ─── Storage keys ─────────────────────────────────────────────────────────────

const DECLINED_KEY = (id: string) => `biz_declined_api_${id}`;
const NOTIF_KEY = (id: string) => `biz_notifications_api_${id}`;

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 9);
}

function getWeekBounds(weeksAgo = 0): { start: Date; end: Date } {
  const now = new Date();
  const day = now.getDay();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((day === 0 ? 7 : day) - 1) - weeksAgo * 7);
  monday.setHours(0, 0, 0, 0);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);
  return { start: monday, end: sunday };
}

// ─── Provider ─────────────────────────────────────────────────────────────────

export function BusinessProvider({ children }: { children: React.ReactNode }) {
  const { accessToken, user } = useAuth();
  const accessTokenRef = useRef(accessToken);
  accessTokenRef.current = accessToken;

  const [business, setBusiness] = useState<BusinessProfile | null>(null);
  const [dbBusinessId, setDbBusinessId] = useState<number | null>(null);
  const [jobs, setJobs] = useState<BusinessJob[]>([]);
  const [sentOffers, setSentOffers] = useState<SentOffer[]>([]);
  const [matchingRequests, setMatchingRequests] = useState<ServiceRequest[]>([]);
  const [declinedIds, setDeclinedIds] = useState<Set<string>>(new Set());
  const [notifications, setNotifications] = useState<BusinessNotification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [dashboardStats, setDashboardStats] = useState<DashboardStats | null>(null);
  const [earnings, setEarnings] = useState<EarningEntry[]>([]);

  const userIdKey = user?.id?.toString() ?? null;

  const fetchBusiness = useCallback(async (token: string) => {
    const api = buildApiClient(token);
    try {
      const biz = await api.get<BusinessProfile>("/businesses/me");
      setBusiness(biz);
      return biz;
    } catch {
      setBusiness(null);
      return null;
    }
  }, []);

  const fetchJobs = useCallback(async (token: string) => {
    const api = buildApiClient(token);
    try {
      const data = await api.get<BusinessJob[]>("/jobs");
      setJobs(data);
    } catch (_) {}
  }, []);

  const fetchMatchingRequests = useCallback(async (token: string) => {
    const api = buildApiClient(token);
    try {
      const data = await api.get<ServiceRequest[]>("/businesses/me/requests");
      const declined = declinedIds;
      setMatchingRequests(data.filter((r) => !declined.has(r.id)));
    } catch (_) {}
  }, [declinedIds]);

  const fetchSentOffers = useCallback(async (token: string) => {
    const api = buildApiClient(token);
    try {
      const data = await api.get<SentOffer[]>("/businesses/me/offers");
      setSentOffers(
        data.map((o: any) => ({
          id: o.id,
          businessId: o.businessId,
          requestId: o.requestId,
          price: o.price,
          currency: o.currency ?? "USD",
          arrivalMinutes: o.etaMinutes ?? 30,
          message: o.message,
          services: o.services ?? [],
          status: o.status === "rejected" ? "declined" : o.status,
          createdAt: o.createdAt,
        }))
      );
    } catch (_) {}
  }, []);

  const fetchStats = useCallback(async (token: string) => {
    const api = buildApiClient(token);
    try {
      const data = await api.get<DashboardStats>("/businesses/me/stats");
      setDashboardStats(data);
    } catch (_) {}
  }, []);

  const fetchEarnings = useCallback(async (token: string) => {
    const api = buildApiClient(token);
    try {
      const data = await api.get<EarningEntry[]>("/businesses/me/earnings");
      setEarnings(data);
    } catch (_) {}
  }, []);

  useEffect(() => {
    if (!accessToken || user?.role !== "business") {
      setBusiness(null);
      setJobs([]);
      setSentOffers([]);
      setMatchingRequests([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);

    (async () => {
      if (userIdKey) {
        try {
          const [decRaw, notifRaw] = await Promise.all([
            AsyncStorage.getItem(DECLINED_KEY(userIdKey)),
            AsyncStorage.getItem(NOTIF_KEY(userIdKey)),
          ]);
          if (decRaw) setDeclinedIds(new Set(JSON.parse(decRaw)));
          if (notifRaw) setNotifications(JSON.parse(notifRaw));
        } catch (_) {}
      }

      await Promise.all([
        fetchBusiness(accessToken),
        fetchJobs(accessToken),
        fetchSentOffers(accessToken),
        fetchMatchingRequests(accessToken),
        fetchStats(accessToken),
        fetchEarnings(accessToken),
      ]);
      setIsLoading(false);
    })();
  }, [accessToken, user?.role, userIdKey]);

  useEffect(() => {
    if (!accessToken || user?.role !== "business") return;

    const jobsInterval = setInterval(() => {
      if (accessTokenRef.current) fetchJobs(accessTokenRef.current);
    }, 10000);

    const requestsInterval = setInterval(() => {
      if (accessTokenRef.current) fetchMatchingRequests(accessTokenRef.current);
    }, 10000);

    return () => {
      clearInterval(jobsInterval);
      clearInterval(requestsInterval);
    };
  }, [accessToken, user?.role, fetchJobs, fetchMatchingRequests]);

  const refreshJobs = useCallback(async () => {
    if (accessTokenRef.current) await fetchJobs(accessTokenRef.current);
  }, [fetchJobs]);

  const refreshMatchingRequests = useCallback(async () => {
    if (accessTokenRef.current) await fetchMatchingRequests(accessTokenRef.current);
  }, [fetchMatchingRequests]);

  const refreshBusiness = useCallback(async (): Promise<BusinessProfile | null> => {
    const token = accessTokenRef.current;
    if (!token) return null;
    return fetchBusiness(token);
  }, [fetchBusiness]);

  const refreshStats = useCallback(async () => {
    if (accessTokenRef.current) {
      await Promise.all([
        fetchStats(accessTokenRef.current),
        fetchEarnings(accessTokenRef.current),
      ]);
    }
  }, [fetchStats, fetchEarnings]);

  const save = useCallback(async (key: string, data: unknown) => {
    try {
      await AsyncStorage.setItem(key, JSON.stringify(data));
    } catch (_) {}
  }, []);

  const createBusiness = useCallback(
    async (
      data: Omit<BusinessProfile, "id" | "ownerId" | "createdAt">
    ) => {
      const token = accessTokenRef.current;
      if (!token) return;
      const api = buildApiClient(token);
      const created = await api.post<BusinessProfile>("/businesses/me", {
        name: data.name,
        description: data.description,
        tagline: data.tagline,
        yearsExperience: data.yearsExperience,
        website: data.website,
        serviceArea: data.serviceArea,
        categories: data.categories,
        serviceRadiusKm: data.serviceRadiusKm,
        lat: data.lat,
        lng: data.lng,
        phone: data.phone,
        email: data.email,
        city: data.city,
        country: data.country,
        currency: data.currency ?? "QAR",
        isAvailable: data.isAvailable,
        workingHours: data.workingHours,
      });
      setBusiness(created);
    },
    []
  );

  const updateBusiness = useCallback(
    async (data: Partial<BusinessProfile>) => {
      const token = accessTokenRef.current;
      if (!token || !business) return;
      const api = buildApiClient(token);
      const body: Record<string, unknown> = {};
      if (data.name !== undefined) body.name = data.name;
      if (data.description !== undefined) body.description = data.description;
      if (data.tagline !== undefined) body.tagline = data.tagline;
      if (data.yearsExperience !== undefined) body.yearsExperience = data.yearsExperience;
      if (data.website !== undefined) body.website = data.website;
      if (data.serviceArea !== undefined) body.serviceArea = data.serviceArea;
      if (data.categories !== undefined) body.categories = data.categories;
      if (data.serviceRadiusKm !== undefined) body.serviceRadiusKm = data.serviceRadiusKm;
      if (data.lat !== undefined) body.lat = data.lat;
      if (data.lng !== undefined) body.lng = data.lng;
      if (data.phone !== undefined) body.phone = data.phone;
      if (data.email !== undefined) body.email = data.email;
      if (data.city !== undefined) body.city = data.city;
      if (data.country !== undefined) body.country = data.country;
      if (data.isAvailable !== undefined) body.isAvailable = data.isAvailable;
      if (data.currency !== undefined) body.currency = data.currency;
      if (data.workingHours !== undefined) body.workingHours = data.workingHours;
      const updated = await api.patch<BusinessProfile>("/businesses/me", body);
      setBusiness(updated);
    },
    [business]
  );

  const sendOffer = useCallback(
    async (
      requestId: string,
      offerData: {
        price: number;
        arrivalMinutes: number;
        message: string;
        services: string[];
      },
      _requestTitle: string
    ) => {
      const token = accessTokenRef.current;
      // Throw rather than return, so the caller does not report a send that never happened.
      if (!token || !business) throw new Error("Business session is not ready. Please try again.");
      const api = buildApiClient(token);
      const offerCurrency = business.currency ?? "QAR";
      const created = await api.post<any>(`/requests/${requestId}/offers`, {
        price: offerData.price,
        etaMinutes: offerData.arrivalMinutes,
        message: offerData.message,
        includedServices: offerData.services,
        currency: offerCurrency,
      });

      const newSentOffer: SentOffer = {
        id: created.id,
        businessId: business.id,
        requestId,
        price: offerData.price,
        currency: offerCurrency,
        arrivalMinutes: offerData.arrivalMinutes,
        message: offerData.message,
        services: offerData.services,
        status: "pending",
        createdAt: created.createdAt ?? new Date().toISOString(),
      };
      setSentOffers((prev) => [...prev, newSentOffer]);

      setMatchingRequests((prev) => prev.filter((r) => r.id !== requestId));
    },
    [business]
  );

  const declineRequest = useCallback(
    async (requestId: string) => {
      const next = new Set(declinedIds);
      next.add(requestId);
      setDeclinedIds(next);
      setMatchingRequests((prev) => prev.filter((r) => r.id !== requestId));
      if (userIdKey) {
        await save(DECLINED_KEY(userIdKey), Array.from(next));
      }
    },
    [declinedIds, userIdKey, save]
  );

  const updateJobStatus = useCallback(
    async (jobId: string, status: JobStatus) => {
      const token = accessTokenRef.current;
      if (!token) return;
      const api = buildApiClient(token);
      const updated = await api.patch<BusinessJob>(`/jobs/${jobId}/status`, { status });
      setJobs((prev) => prev.map((j) => (j.id === jobId ? updated : j)));
    },
    []
  );

  const proposeJobSchedule = useCallback(
    async (jobId: string, date: string, time: string) => {
      const token = accessTokenRef.current;
      if (!token) throw new Error("Not authenticated");
      const updated = await buildApiClient(token).post<BusinessJob>(`/jobs/${jobId}/schedule`, { date, time });
      setJobs((prev) => prev.map((j) => (j.id === jobId ? updated : j)));
    },
    []
  );

  const respondToCancellation = useCallback(
    async (jobId: string, approve: boolean) => {
      const token = accessTokenRef.current;
      if (!token) throw new Error("Not authenticated");
      const updated = await buildApiClient(token).post<BusinessJob>(
        `/jobs/${jobId}/cancellation/${approve ? "approve" : "reject"}`,
        {}
      );
      setJobs((prev) => prev.map((j) => (j.id === jobId ? updated : j)));
    },
    []
  );

  const respondToJob = useCallback(
    async (jobId: string, accept: boolean) => {
      const token = accessTokenRef.current;
      if (!token) throw new Error("Not authenticated");
      const updated = await buildApiClient(token).post<BusinessJob>(
        `/jobs/${jobId}/${accept ? "accept" : "decline"}`,
        {}
      );
      setJobs((prev) => prev.map((j) => (j.id === jobId ? updated : j)));
    },
    []
  );

  const markJobPaid = useCallback(
    async (jobId: string) => {
      const token = accessTokenRef.current;
      if (!token) throw new Error("Not authenticated");
      const api = buildApiClient(token);
      if (__DEV__) console.log("[JOBS] MARK_PAID_PRESSED", { jobId });
      if (__DEV__) console.log("[JOBS] PAYMENT_UPDATE_STARTED", { jobId });
      const response = await api.post<unknown>(`/jobs/${jobId}/mark-paid`, {});
      if (__DEV__) console.log("[JOBS] PAYMENT_UPDATE_RESPONSE", response);
      if (__DEV__) console.log("[JOBS] PAYMENT_UPDATE_SUCCESS", { jobId });
      setJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, isPaid: true } : j)));
      const job = jobs.find((j) => j.id === jobId);
      if (job && userIdKey) {
        const notif: BusinessNotification = {
          id: genId(),
          businessId: business?.id ?? "",
          type: "payment_received",
          title: "Payment Received",
          body: `${job.currency} ${job.price.toFixed(2)} received for "${job.title}".`,
          isRead: false,
          createdAt: new Date().toISOString(),
          relatedId: jobId,
        };
        const nextNotifs = [notif, ...notifications];
        setNotifications(nextNotifs);
        await save(NOTIF_KEY(userIdKey), nextNotifs);
      }
      if (token) {
        await Promise.all([
          fetchStats(token),
          fetchEarnings(token),
        ]);
      }
    },
    [jobs, business, notifications, userIdKey, save, fetchStats, fetchEarnings]
  );

  const markNotificationRead = useCallback(
    async (id: string) => {
      const updated = notifications.map((n) =>
        n.id === id ? { ...n, isRead: true } : n
      );
      setNotifications(updated);
      if (userIdKey) await save(NOTIF_KEY(userIdKey), updated);
    },
    [notifications, userIdKey, save]
  );

  const markAllNotificationsRead = useCallback(async () => {
    const updated = notifications.map((n) => ({ ...n, isRead: true }));
    setNotifications(updated);
    if (userIdKey) await save(NOTIF_KEY(userIdKey), updated);
  }, [notifications, userIdKey, save]);

  const getMatchingRequests = useCallback(
    (_allRequests: ServiceRequest[]): ServiceRequest[] => {
      return matchingRequests;
    },
    [matchingRequests]
  );

  const getWeeklyEarnings = useCallback(() => {
    const currency = "USD";
    const { start } = getWeekBounds(0);
    const paid = jobs.filter((j) => j.status === "completed" && j.isPaid);
    const byDay = [0, 1, 2, 3, 4, 5, 6].map((offset) => {
      const dayStart = new Date(start);
      dayStart.setDate(start.getDate() + offset);
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(dayStart);
      dayEnd.setHours(23, 59, 59, 999);
      return paid
        .filter((j) => {
          if (!j.completedAt) return false;
          const d = new Date(j.completedAt);
          return d >= dayStart && d <= dayEnd;
        })
        .reduce((sum, j) => sum + j.price, 0);
    });
    return { total: byDay.reduce((a, b) => a + b, 0), byDay, currency };
  }, [jobs]);

  const getMonthlyEarnings = useCallback(() => {
    const currency = "USD";
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const total = jobs
      .filter(
        (j) =>
          j.status === "completed" &&
          j.isPaid &&
          j.completedAt &&
          new Date(j.completedAt) >= monthStart
      )
      .reduce((sum, j) => sum + j.price, 0);
    return { total, currency };
  }, [jobs]);

  const getWeeklyChange = useCallback(() => {
    const curr = getWeeklyEarnings().total;
    const { start, end } = getWeekBounds(1);
    const prev = jobs
      .filter((j) => {
        if (j.status !== "completed" || !j.isPaid || !j.completedAt) return false;
        const d = new Date(j.completedAt);
        return d >= start && d <= end;
      })
      .reduce((sum, j) => sum + j.price, 0);
    if (prev === 0 && curr === 0) return "0%";
    if (prev === 0) return "No previous data";
    const pct = ((curr - prev) / prev) * 100;
    return `${pct >= 0 ? "+" : ""}${pct.toFixed(0)}%`;
  }, [jobs, getWeeklyEarnings]);

  const unreadNotificationCount = notifications.filter((n) => !n.isRead).length;
  const activeJobCount = jobs.filter(
    (j) => !["completed", "cancelled"].includes(j.status)
  ).length;
  const newRequestCount = useCallback(
    (_allRequests: ServiceRequest[]) => matchingRequests.length,
    [matchingRequests]
  );

  return (
    <BusinessContext.Provider
      value={{
        ownerId: user?.id?.toString() ?? null,
        business,
        jobs,
        sentOffers,
        matchingRequests,
        declinedRequestIds: declinedIds,
        notifications,
        isLoading,
        dashboardStats,
        earnings,
        createBusiness,
        updateBusiness,
        sendOffer,
        declineRequest,
        updateJobStatus,
        proposeJobSchedule,
        respondToCancellation,
        respondToJob,
        markJobPaid,
        markNotificationRead,
        markAllNotificationsRead,
        getMatchingRequests,
        getWeeklyEarnings,
        getMonthlyEarnings,
        getWeeklyChange,
        unreadNotificationCount,
        activeJobCount,
        newRequestCount,
        refreshJobs,
        refreshMatchingRequests,
        refreshBusiness,
        refreshStats,
      }}
    >
      {children}
    </BusinessContext.Provider>
  );
}

export function useBusiness() {
  const ctx = useContext(BusinessContext);
  if (!ctx) throw new Error("useBusiness must be used within BusinessProvider");
  return ctx;
}
