import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useTorchy, ServiceRequest, BusinessOffer as TorchyOffer } from "./TorchyContext";
import { useAuth } from "./AuthContext";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface BusinessProfile {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  phone: string;
  email: string;
  categories: string[];
  serviceRadiusKm: number;
  city: string;
  country: string;
  currency: string;
  isAvailable: boolean;
  verificationStatus: "unverified" | "pending" | "verified";
  rating: number;
  reviewCount: number;
  createdAt: string;
}

export type JobStatus =
  | "pending"
  | "scheduled"
  | "on_the_way"
  | "arrived"
  | "in_progress"
  | "completed"
  | "cancelled";

export const JOB_STATUS_LABELS: Record<JobStatus, string> = {
  pending: "Pending",
  scheduled: "Scheduled",
  on_the_way: "On The Way",
  arrived: "Arrived",
  in_progress: "In Progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const VALID_NEXT_STATUSES: Record<JobStatus, JobStatus[]> = {
  pending: ["scheduled", "on_the_way", "cancelled"],
  scheduled: ["on_the_way", "cancelled"],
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
  title: string;
  category: string;
  price: number;
  currency: string;
  status: JobStatus;
  isPaid: boolean;
  scheduledAt?: string;
  completedAt?: string;
  createdAt: string;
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
  type: "new_request" | "offer_accepted" | "new_message" | "payment_received" | "verification";
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
  relatedId?: string;
}

// ─── Context interface ────────────────────────────────────────────────────────

interface BusinessContextValue {
  ownerId: string | null;
  business: BusinessProfile | null;
  jobs: BusinessJob[];
  sentOffers: SentOffer[];
  declinedRequestIds: Set<string>;
  notifications: BusinessNotification[];
  isLoading: boolean;
  createBusiness: (
    data: Omit<BusinessProfile, "id" | "ownerId" | "verificationStatus" | "rating" | "reviewCount" | "createdAt">
  ) => Promise<void>;
  updateBusiness: (data: Partial<BusinessProfile>) => Promise<void>;
  sendOffer: (
    requestId: string,
    offer: { price: number; arrivalMinutes: number; message: string; services: string[] },
    requestTitle: string
  ) => Promise<void>;
  declineRequest: (requestId: string) => Promise<void>;
  updateJobStatus: (jobId: string, status: JobStatus) => Promise<void>;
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
}

const BusinessContext = createContext<BusinessContextValue | null>(null);

// ─── Storage keys (per ownerId) ───────────────────────────────────────────────

const OWNER_ID_KEY = "business_owner_id_v1";
const PROFILE_KEY = (id: string) => `biz_profile_${id}`;
const JOBS_KEY = (id: string) => `biz_jobs_${id}`;
const SENT_OFFERS_KEY = (id: string) => `biz_sent_offers_${id}`;
const DECLINED_KEY = (id: string) => `biz_declined_${id}`;
const NOTIF_KEY = (id: string) => `biz_notifications_${id}`;

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 9);
}

function getWeekBounds(weeksAgo = 0): { start: Date; end: Date } {
  const now = new Date();
  const day = now.getDay(); // 0=Sun
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((day === 0 ? 7 : day) - 1) - weeksAgo * 7);
  monday.setHours(0, 0, 0, 0);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);
  return { start: monday, end: sunday };
}

// ─── Provider ─────────────────────────────────────────────────────────────────
// Must be placed INSIDE TorchyProvider so it can call useTorchy().

export function BusinessProvider({ children }: { children: React.ReactNode }) {
  const { requests, addOfferToRequest } = useTorchy();
  const { accessToken } = useAuth();
  const tokenRef = useRef(accessToken);
  useEffect(() => { tokenRef.current = accessToken; }, [accessToken]);

  const [ownerId, setOwnerId] = useState<string | null>(null);
  const [business, setBusiness] = useState<BusinessProfile | null>(null);
  const [dbBusinessId, setDbBusinessId] = useState<number | null>(null);
  const [jobs, setJobs] = useState<BusinessJob[]>([]);
  const [sentOffers, setSentOffers] = useState<SentOffer[]>([]);
  const [declinedIds, setDeclinedIds] = useState<Set<string>>(new Set());
  const [notifications, setNotifications] = useState<BusinessNotification[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const apiCall = useCallback(async (path: string, options?: RequestInit) => {
    const token = tokenRef.current;
    const res = await fetch(`/api${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options?.headers ?? {}),
      },
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  }, []);

  // ── Bootstrap ──
  useEffect(() => {
    (async () => {
      try {
        let id = await AsyncStorage.getItem(OWNER_ID_KEY);
        if (!id) {
          id = genId();
          await AsyncStorage.setItem(OWNER_ID_KEY, id);
        }
        setOwnerId(id);

        const [profRaw, jobsRaw, offersRaw, decRaw, notifRaw] = await Promise.all([
          AsyncStorage.getItem(PROFILE_KEY(id)),
          AsyncStorage.getItem(JOBS_KEY(id)),
          AsyncStorage.getItem(SENT_OFFERS_KEY(id)),
          AsyncStorage.getItem(DECLINED_KEY(id)),
          AsyncStorage.getItem(NOTIF_KEY(id)),
        ]);

        if (profRaw) setBusiness(JSON.parse(profRaw));
        if (jobsRaw) setJobs(JSON.parse(jobsRaw));
        if (offersRaw) setSentOffers(JSON.parse(offersRaw));
        if (decRaw) setDeclinedIds(new Set(JSON.parse(decRaw)));
        if (notifRaw) setNotifications(JSON.parse(notifRaw));

        // Try loading from DB (may fail if not authenticated yet)
        if (tokenRef.current) {
          try {
            const { business: dbBiz } = await apiCall("/businesses/mine");
            if (dbBiz) {
              setDbBusinessId(dbBiz.id);
              const ci = (dbBiz.contactInfo ?? {}) as Record<string, string>;
              const mapped: BusinessProfile = {
                id: String(dbBiz.id),
                ownerId: String(dbBiz.ownerId),
                name: dbBiz.name,
                description: dbBiz.description ?? "",
                phone: ci.phone ?? "",
                email: ci.email ?? "",
                categories: (dbBiz.categories ?? []) as string[],
                serviceRadiusKm: dbBiz.serviceRadiusKm ?? 10,
                city: ci.city ?? "",
                country: ci.country ?? "",
                currency: ci.currency ?? "USD",
                isAvailable: true,
                verificationStatus: "unverified",
                rating: 0,
                reviewCount: 0,
                createdAt: dbBiz.createdAt,
              };
              setBusiness(mapped);
              await AsyncStorage.setItem(PROFILE_KEY(id), JSON.stringify(mapped));
            }
          } catch {}
        }
      } catch (_) {}
      setIsLoading(false);
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Sync: accepted offers → jobs ──
  useEffect(() => {
    if (!business || !ownerId || sentOffers.length === 0) return;

    let jobsUpdated = false;
    let newJobs: BusinessJob[] = [...jobs];
    let newOffers: SentOffer[] = [...sentOffers];
    let newNotifs: BusinessNotification[] = [...notifications];

    requests.forEach((req) => {
      if (!req.acceptedOfferId) return;
      const sentOffer = newOffers.find(
        (o) => o.id === req.acceptedOfferId && o.requestId === req.id && o.status === "pending"
      );
      if (!sentOffer) return;
      if (newJobs.some((j) => j.offerId === sentOffer.id)) return;

      const newJob: BusinessJob = {
        id: genId(),
        businessId: business.id,
        requestId: req.id,
        offerId: sentOffer.id,
        customerName: "Customer",
        title: req.summary || req.userMessage.substring(0, 60),
        category: req.serviceType,
        price: sentOffer.price,
        currency: sentOffer.currency,
        status: "pending",
        isPaid: false,
        createdAt: new Date().toISOString(),
      };
      newJobs = [...newJobs, newJob];
      newOffers = newOffers.map((o) =>
        o.id === sentOffer.id ? { ...o, status: "accepted" as const } : o
      );
      newNotifs = [
        {
          id: genId(),
          businessId: business.id,
          type: "offer_accepted",
          title: "Offer Accepted!",
          body: `Your offer for "${newJob.title}" was accepted.`,
          isRead: false,
          createdAt: new Date().toISOString(),
          relatedId: newJob.id,
        },
        ...newNotifs,
      ];
      jobsUpdated = true;
    });

    if (jobsUpdated) {
      setJobs(newJobs);
      setSentOffers(newOffers);
      setNotifications(newNotifs);
      AsyncStorage.setItem(JOBS_KEY(ownerId), JSON.stringify(newJobs)).catch(() => {});
      AsyncStorage.setItem(SENT_OFFERS_KEY(ownerId), JSON.stringify(newOffers)).catch(() => {});
      AsyncStorage.setItem(NOTIF_KEY(ownerId), JSON.stringify(newNotifs)).catch(() => {});
    }
  }, [requests]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = useCallback(async (key: string, data: unknown) => {
    try { await AsyncStorage.setItem(key, JSON.stringify(data)); } catch (_) {}
  }, []);

  // ── Actions ──

  const createBusiness = useCallback(
    async (data: Omit<BusinessProfile, "id" | "ownerId" | "verificationStatus" | "rating" | "reviewCount" | "createdAt">) => {
      if (!ownerId) return;

      // Try to persist to DB first
      let dbId: number | null = null;
      try {
        const { business: dbBiz } = await apiCall("/businesses", {
          method: "POST",
          body: JSON.stringify({
            name: data.name,
            description: data.description,
            phone: data.phone,
            email: data.email,
            categories: data.categories,
            serviceRadiusKm: data.serviceRadiusKm,
            city: data.city,
            country: data.country,
            currency: data.currency,
          }),
        });
        if (dbBiz?.id) {
          dbId = dbBiz.id;
          setDbBusinessId(dbId);
        }
      } catch {}

      const profile: BusinessProfile = {
        ...data,
        id: dbId ? String(dbId) : genId(),
        ownerId,
        verificationStatus: "unverified",
        rating: 0,
        reviewCount: 0,
        createdAt: new Date().toISOString(),
      };
      setBusiness(profile);
      await save(PROFILE_KEY(ownerId), profile);
    },
    [ownerId, save, apiCall]
  );

  const updateBusiness = useCallback(
    async (data: Partial<BusinessProfile>) => {
      if (!business || !ownerId) return;
      const updated = { ...business, ...data };
      setBusiness(updated);
      await save(PROFILE_KEY(ownerId), updated);
    },
    [business, ownerId, save]
  );

  const sendOffer = useCallback(
    async (
      requestId: string,
      offerData: { price: number; arrivalMinutes: number; message: string; services: string[] },
      requestTitle: string
    ) => {
      if (!business || !ownerId) return;
      const offer: SentOffer = {
        id: genId(),
        businessId: business.id,
        requestId,
        price: offerData.price,
        currency: business.currency,
        arrivalMinutes: offerData.arrivalMinutes,
        message: offerData.message,
        services: offerData.services,
        status: "pending",
        createdAt: new Date().toISOString(),
      };
      const nextOffers = [...sentOffers, offer];
      setSentOffers(nextOffers);
      await save(SENT_OFFERS_KEY(ownerId), nextOffers);

      // Surface the offer in the consumer's feed
      addOfferToRequest(requestId, {
        id: offer.id,
        businessId: business.id,
        businessName: business.name,
        price: offer.price,
        currency: business.currency,
        etaMinutes: offer.arrivalMinutes,
        rating: business.rating,
        reviewCount: business.reviewCount,
        message: offer.message,
        isVerified: business.verificationStatus === "verified",
        services: offer.services,
        createdAt: offer.createdAt,
      });
    },
    [business, ownerId, sentOffers, save, addOfferToRequest]
  );

  const declineRequest = useCallback(
    async (requestId: string) => {
      if (!ownerId) return;
      const next = new Set(declinedIds);
      next.add(requestId);
      setDeclinedIds(next);
      await save(DECLINED_KEY(ownerId), Array.from(next));
    },
    [ownerId, declinedIds, save]
  );

  const updateJobStatus = useCallback(
    async (jobId: string, status: JobStatus) => {
      if (!ownerId) return;

      // Attempt to sync to DB if the jobId is numeric (DB-backed job)
      const numericId = parseInt(jobId);
      if (!isNaN(numericId)) {
        try {
          await apiCall(`/jobs/${numericId}/status`, {
            method: "PATCH",
            body: JSON.stringify({ status }),
          });
        } catch {}
      }

      const updated = jobs.map((j) => {
        if (j.id !== jobId) return j;
        const extra: Partial<BusinessJob> = {};
        if (status === "completed") extra.completedAt = new Date().toISOString();
        return { ...j, status, ...extra };
      });
      setJobs(updated);
      await save(JOBS_KEY(ownerId), updated);
    },
    [ownerId, jobs, save, apiCall]
  );

  const markJobPaid = useCallback(
    async (jobId: string) => {
      if (!ownerId || !business) return;
      const updated = jobs.map((j) => (j.id === jobId ? { ...j, isPaid: true } : j));
      setJobs(updated);
      await save(JOBS_KEY(ownerId), updated);

      const job = jobs.find((j) => j.id === jobId);
      if (job) {
        const notif: BusinessNotification = {
          id: genId(),
          businessId: business.id,
          type: "payment_received",
          title: "Payment Received",
          body: `${job.currency} ${job.price.toFixed(2)} received for "${job.title}".`,
          isRead: false,
          createdAt: new Date().toISOString(),
          relatedId: jobId,
        };
        const nextNotifs = [notif, ...notifications];
        setNotifications(nextNotifs);
        await save(NOTIF_KEY(ownerId), nextNotifs);
      }
    },
    [ownerId, business, jobs, notifications, save]
  );

  const markNotificationRead = useCallback(
    async (id: string) => {
      if (!ownerId) return;
      const updated = notifications.map((n) => (n.id === id ? { ...n, isRead: true } : n));
      setNotifications(updated);
      await save(NOTIF_KEY(ownerId), updated);
    },
    [ownerId, notifications, save]
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!ownerId) return;
    const updated = notifications.map((n) => ({ ...n, isRead: true }));
    setNotifications(updated);
    await save(NOTIF_KEY(ownerId), updated);
  }, [ownerId, notifications, save]);

  // ── Computed ──

  const getMatchingRequests = useCallback(
    (allRequests: ServiceRequest[]): ServiceRequest[] => {
      if (!business) return [];
      const sentIds = new Set(sentOffers.map((o) => o.requestId));
      return allRequests.filter((req) => {
        if (declinedIds.has(req.id)) return false;
        if (sentIds.has(req.id)) return false;
        if (req.status !== "broadcasting" && req.status !== "receiving_offers") return false;
        if (business.categories.length > 0) {
          const matches = business.categories.some(
            (cat) =>
              req.serviceType.toLowerCase().includes(cat.toLowerCase()) ||
              cat.toLowerCase().includes(req.serviceType.toLowerCase())
          );
          if (!matches) return false;
        }
        return true;
      });
    },
    [business, sentOffers, declinedIds]
  );

  const getWeeklyEarnings = useCallback(() => {
    const currency = business?.currency ?? "QAR";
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
  }, [jobs, business]);

  const getMonthlyEarnings = useCallback(() => {
    const currency = business?.currency ?? "QAR";
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const total = jobs
      .filter((j) => j.status === "completed" && j.isPaid && j.completedAt && new Date(j.completedAt) >= monthStart)
      .reduce((sum, j) => sum + j.price, 0);
    return { total, currency };
  }, [jobs, business]);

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
  const activeJobCount = jobs.filter((j) => !["completed", "cancelled"].includes(j.status)).length;
  const newRequestCount = useCallback(
    (allRequests: ServiceRequest[]) => getMatchingRequests(allRequests).length,
    [getMatchingRequests]
  );

  return (
    <BusinessContext.Provider
      value={{
        ownerId,
        business,
        jobs,
        sentOffers,
        declinedRequestIds: declinedIds,
        notifications,
        isLoading,
        createBusiness,
        updateBusiness,
        sendOffer,
        declineRequest,
        updateJobStatus,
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
      }}
    >
      {children}
    </BusinessContext.Provider>
  );
}

export function useBusiness() {
  const ctx = useContext(BusinessContext);
  if (!ctx) throw new Error("useBusiness must be used inside BusinessProvider");
  return ctx;
}
