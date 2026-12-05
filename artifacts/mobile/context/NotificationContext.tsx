import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useAuth } from "@/context/AuthContext";
import { buildApiClient } from "@/lib/api";

export type NotificationType =
  | "new_offer"
  | "offer_accepted"
  | "new_message"
  | "provider_arriving"
  | "job_completed"
  | "payment_received"
  | "job_update"
  | "offer_rejected"
  | "job_scheduled"
  | "cancellation_requested"
  | "cancellation_approved"
  | "cancellation_rejected"
  | "request_update";

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  data?: Record<string, unknown> | null;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

interface NotificationContextValue {
  notifications: AppNotification[];
  unreadCount: number;
  isLoading: boolean;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  refresh: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

const POLL_INTERVAL = 10_000;

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { accessToken } = useAuth();
  const accessTokenRef = useRef(accessToken);
  accessTokenRef.current = accessToken;

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const fetchNotifications = useCallback(async (token: string) => {
    const api = buildApiClient(token);
    try {
      const data = await api.get<AppNotification[]>("/notifications");
      setNotifications(data);
    } catch (_) {}
  }, []);

  const refresh = useCallback(async () => {
    const token = accessTokenRef.current;
    if (!token) return;
    setIsLoading(true);
    try {
      await fetchNotifications(token);
    } finally {
      setIsLoading(false);
    }
  }, [fetchNotifications]);

  useEffect(() => {
    if (!accessToken) {
      setNotifications([]);
      return;
    }

    fetchNotifications(accessToken);

    const interval = setInterval(() => {
      if (accessTokenRef.current) {
        fetchNotifications(accessTokenRef.current);
      }
    }, POLL_INTERVAL);

    return () => clearInterval(interval);
  }, [accessToken, fetchNotifications]);

  const markRead = useCallback(async (id: string) => {
    const token = accessTokenRef.current;
    if (!token) return;
    const api = buildApiClient(token);
    try {
      await api.post(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true, readAt: new Date().toISOString() } : n))
      );
    } catch (_) {}
  }, []);

  const markAllRead = useCallback(async () => {
    const token = accessTokenRef.current;
    if (!token) return;
    const api = buildApiClient(token);
    try {
      await api.post("/notifications/read-all");
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, isRead: true, readAt: new Date().toISOString() }))
      );
    } catch (_) {}
  }, []);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <NotificationContext.Provider value={{ notifications, unreadCount, isLoading, markRead, markAllRead, refresh }}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error("useNotifications must be used within NotificationProvider");
  return ctx;
}
