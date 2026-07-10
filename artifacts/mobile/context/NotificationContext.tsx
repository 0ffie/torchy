import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useTorchy } from "@/context/TorchyContext";

export interface AppNotification {
  id: string;
  type: "new_offer" | "offer_updated" | "job_update" | "message" | "system";
  title: string;
  body: string;
  relatedRequestId?: string;
  relatedOfferId?: string;
  isRead: boolean;
  createdAt: string;
}

interface NotificationContextValue {
  notifications: AppNotification[];
  unreadCount: number;
  addNotification: (n: Omit<AppNotification, "id" | "createdAt" | "isRead">) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

const STORAGE_KEY = "torchy_notifications_guest";

function generateId(): string {
  return Date.now().toString() + Math.random().toString(36).substring(2, 7);
}

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const { requests } = useTorchy();
  const prevOfferCountsRef = useRef<Map<string, number>>(new Map());
  const initializedRef = useRef(false);

  // Load persisted notifications
  useEffect(() => {
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);
        if (stored) setNotifications(JSON.parse(stored));
      } catch (_) {}
      initializedRef.current = true;
    })();
  }, []);

  const persist = useCallback(async (notifs: AppNotification[]) => {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(notifs));
    } catch (_) {}
  }, []);

  const addNotification = useCallback(
    (n: Omit<AppNotification, "id" | "createdAt" | "isRead">) => {
      const newNotif: AppNotification = {
        ...n,
        id: generateId(),
        isRead: false,
        createdAt: new Date().toISOString(),
      };
      setNotifications((prev) => {
        const updated = [newNotif, ...prev];
        persist(updated);
        return updated;
      });
    },
    [persist]
  );

  // Watch for new offers and generate notifications
  useEffect(() => {
    if (!initializedRef.current) return;

    requests.forEach((req) => {
      const prevCount = prevOfferCountsRef.current.get(req.id) ?? -1;
      const currentCount = req.offers.length;

      if (prevCount === -1) {
        // First time seeing this request — just record the count
        prevOfferCountsRef.current.set(req.id, currentCount);
        return;
      }

      if (currentCount > prevCount) {
        const newOffers = req.offers.slice(prevCount);
        newOffers.forEach((offer) => {
          addNotification({
            type: "new_offer",
            title: "New offer received",
            body: `${offer.businessName} offered ${offer.price > 0 ? `${offer.price} ${offer.currency ?? "QAR"}` : "a quote"} for your ${req.serviceType || "service"} request.`,
            relatedRequestId: req.id,
            relatedOfferId: offer.id,
          });
        });
      }

      prevOfferCountsRef.current.set(req.id, currentCount);
    });
  }, [requests, addNotification]);

  const markRead = useCallback(
    (id: string) => {
      setNotifications((prev) => {
        const updated = prev.map((n) => (n.id === id ? { ...n, isRead: true } : n));
        persist(updated);
        return updated;
      });
    },
    [persist]
  );

  const markAllRead = useCallback(() => {
    setNotifications((prev) => {
      const updated = prev.map((n) => ({ ...n, isRead: true }));
      persist(updated);
      return updated;
    });
  }, [persist]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <NotificationContext.Provider
      value={{ notifications, unreadCount, addNotification, markRead, markAllRead }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error("useNotifications must be used within NotificationProvider");
  return ctx;
}
