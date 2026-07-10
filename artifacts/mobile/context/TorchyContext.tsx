import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

export type Urgency = "low" | "medium" | "high" | "emergency";

export interface BusinessOffer {
  id: string;
  businessName: string;
  price: number;
  etaMinutes: number;
  rating: number;
  reviewCount: number;
  message: string;
  isVerified: boolean;
}

export interface ServiceRequest {
  id: string;
  userMessage: string;
  serviceType: string;
  urgency: Urgency;
  summary: string;
  followUpQuestion: string | null;
  status: "analyzing" | "broadcasting" | "receiving_offers" | "accepted" | "completed" | "cancelled";
  offers: BusinessOffer[];
  acceptedOfferId?: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  requestId?: string;
  type?: "text" | "analysis" | "offer_update";
  createdAt: string;
}

interface TorchyContextValue {
  requests: ServiceRequest[];
  messages: ChatMessage[];
  activeRequestId: string | null;
  isAnalyzing: boolean;
  addMessage: (msg: Omit<ChatMessage, "id" | "createdAt">) => ChatMessage;
  sendRequest: (userMessage: string) => Promise<void>;
  acceptOffer: (requestId: string, offerId: string) => void;
  cancelRequest: (requestId: string) => void;
  clearMessages: () => void;
  getActiveRequest: () => ServiceRequest | null;
}

const TorchyContext = createContext<TorchyContextValue | null>(null);

const STORAGE_KEY = "torchy_requests";
const MESSAGES_KEY = "torchy_messages";

function generateId(): string {
  return Date.now().toString() + Math.random().toString(36).substring(2, 9);
}

export function TorchyProvider({ children }: { children: React.ReactNode }) {
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeRequestId, setActiveRequestId] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [storedRequests, storedMessages] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEY),
          AsyncStorage.getItem(MESSAGES_KEY),
        ]);
        if (storedRequests) {
          const parsed: ServiceRequest[] = JSON.parse(storedRequests);
          setRequests(parsed);
          const active = parsed.find(
            (r) => r.status === "broadcasting" || r.status === "receiving_offers"
          );
          if (active) setActiveRequestId(active.id);
        }
        if (storedMessages) {
          setMessages(JSON.parse(storedMessages));
        }
      } catch (_) {}
    })();
  }, []);

  const persistRequests = useCallback(async (reqs: ServiceRequest[]) => {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(reqs));
    } catch (_) {}
  }, []);

  const persistMessages = useCallback(async (msgs: ChatMessage[]) => {
    try {
      await AsyncStorage.setItem(MESSAGES_KEY, JSON.stringify(msgs));
    } catch (_) {}
  }, []);

  const addMessage = useCallback(
    (msg: Omit<ChatMessage, "id" | "createdAt">): ChatMessage => {
      const newMsg: ChatMessage = {
        ...msg,
        id: generateId(),
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => {
        const updated = [...prev, newMsg];
        persistMessages(updated);
        return updated;
      });
      return newMsg;
    },
    [persistMessages]
  );

  const sendRequest = useCallback(
    async (userMessage: string) => {
      if (isAnalyzing) return;
      setIsAnalyzing(true);

      addMessage({ role: "user", content: userMessage, type: "text" });

      const domain = process.env.EXPO_PUBLIC_DOMAIN;
      const baseUrl = domain ? `https://${domain}` : "";

      try {
        const response = await fetch(`${baseUrl}/api/ai/analyze`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: userMessage }),
        });

        if (!response.ok) throw new Error("Analysis failed");
        const data = await response.json();

        const requestId = generateId();
        const newRequest: ServiceRequest = {
          id: requestId,
          userMessage,
          serviceType: data.serviceType ?? "General Service",
          urgency: data.urgency ?? "medium",
          summary: data.summary ?? userMessage,
          followUpQuestion: data.followUpQuestion ?? null,
          status: "broadcasting",
          offers: [],
          createdAt: new Date().toISOString(),
        };

        setRequests((prev) => {
          const updated = [newRequest, ...prev];
          persistRequests(updated);
          return updated;
        });
        setActiveRequestId(requestId);

        addMessage({
          role: "assistant",
          content: JSON.stringify({
            serviceType: data.serviceType,
            urgency: data.urgency,
            summary: data.summary,
            followUpQuestion: data.followUpQuestion,
          }),
          type: "analysis",
          requestId,
        });

        setTimeout(() => {
          if (data.offers && data.offers.length > 0) {
            setRequests((prev) => {
              const updated = prev.map((r) =>
                r.id === requestId
                  ? { ...r, status: "receiving_offers" as const, offers: data.offers }
                  : r
              );
              persistRequests(updated);
              return updated;
            });

            addMessage({
              role: "assistant",
              content: `${data.offers.length} businesses responded to your request.`,
              type: "offer_update",
              requestId,
            });
          }
        }, 2500);
      } catch (err) {
        addMessage({
          role: "assistant",
          content: "Sorry, I couldn't analyze your request right now. Please try again.",
          type: "text",
        });
      } finally {
        setIsAnalyzing(false);
      }
    },
    [isAnalyzing, addMessage, persistRequests]
  );

  const acceptOffer = useCallback(
    (requestId: string, offerId: string) => {
      setRequests((prev) => {
        const updated = prev.map((r) =>
          r.id === requestId
            ? { ...r, status: "accepted" as const, acceptedOfferId: offerId }
            : r
        );
        persistRequests(updated);
        return updated;
      });
    },
    [persistRequests]
  );

  const cancelRequest = useCallback(
    (requestId: string) => {
      setRequests((prev) => {
        const updated = prev.map((r) =>
          r.id === requestId ? { ...r, status: "cancelled" as const } : r
        );
        persistRequests(updated);
        return updated;
      });
      if (activeRequestId === requestId) setActiveRequestId(null);
    },
    [activeRequestId, persistRequests]
  );

  const clearMessages = useCallback(() => {
    setMessages([]);
    persistMessages([]);
  }, [persistMessages]);

  const getActiveRequest = useCallback((): ServiceRequest | null => {
    if (!activeRequestId) return null;
    return requests.find((r) => r.id === activeRequestId) ?? null;
  }, [activeRequestId, requests]);

  return (
    <TorchyContext.Provider
      value={{
        requests,
        messages,
        activeRequestId,
        isAnalyzing,
        addMessage,
        sendRequest,
        acceptOffer,
        cancelRequest,
        clearMessages,
        getActiveRequest,
      }}
    >
      {children}
    </TorchyContext.Provider>
  );
}

export function useTorchy() {
  const ctx = useContext(TorchyContext);
  if (!ctx) throw new Error("useTorchy must be used inside TorchyProvider");
  return ctx;
}
