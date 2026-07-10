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
  businessId?: string;
  businessName: string;
  price: number;
  currency?: string;
  etaMinutes: number;
  rating: number;
  reviewCount: number;
  message: string;
  isVerified: boolean;
  services?: string[];
  createdAt?: string;
}

export interface ServiceRequest {
  id: string;
  userMessage: string;
  serviceType: string;
  urgency: Urgency;
  summary: string;
  followUpQuestion: string | null;
  status: "analyzing" | "broadcasting" | "receiving_offers" | "accepted" | "in_progress" | "completed" | "cancelled" | "scheduled";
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

export interface Conversation {
  id: string;
  providerId: string;
  providerName: string;
  providerInitials: string;
  serviceCategory: string;
  requestId?: string;
  lastMessage?: string;
  lastMessageAt?: string;
  unreadCount: number;
  isVerified: boolean;
  createdAt: string;
}

interface FindOrCreateConversationParams {
  requestId: string;
  offerId: string;
  providerName: string;
  serviceType: string;
  isVerified: boolean;
}

interface TorchyContextValue {
  requests: ServiceRequest[];
  messages: ChatMessage[];
  conversations: Conversation[];
  activeRequestId: string | null;
  isAnalyzing: boolean;
  addMessage: (msg: Omit<ChatMessage, "id" | "createdAt">) => ChatMessage;
  sendRequest: (userMessage: string) => Promise<string>;
  acceptOffer: (requestId: string, offerId: string) => void;
  cancelRequest: (requestId: string) => void;
  clearMessages: () => void;
  clearConversations: () => void;
  getActiveRequest: () => ServiceRequest | null;
  findOrCreateConversation: (params: FindOrCreateConversationParams) => Conversation;
  markConversationRead: (conversationId: string) => void;
  updateConversationMessage: (requestId: string, message: string) => void;
  addOfferToRequest: (requestId: string, offer: BusinessOffer) => void;
}

const TorchyContext = createContext<TorchyContextValue | null>(null);

const STORAGE_KEY = "torchy_requests_v2";
const MESSAGES_KEY = "torchy_messages_v2";
const CONVERSATIONS_KEY = "torchy_conversations_guest";

function generateId(): string {
  return Date.now().toString() + Math.random().toString(36).substring(2, 9);
}

export function TorchyProvider({ children }: { children: React.ReactNode }) {
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeRequestId, setActiveRequestId] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [storedRequests, storedMessages, storedConversations] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEY),
          AsyncStorage.getItem(MESSAGES_KEY),
          AsyncStorage.getItem(CONVERSATIONS_KEY),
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
        if (storedConversations) {
          setConversations(JSON.parse(storedConversations));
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

  const persistConversations = useCallback(async (convs: Conversation[]) => {
    try {
      await AsyncStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(convs));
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
    async (userMessage: string): Promise<string> => {
      const requestId = generateId();
      if (isAnalyzing) return requestId;
      setIsAnalyzing(true);

      const domain = process.env.EXPO_PUBLIC_DOMAIN;
      const baseUrl = domain ? `https://${domain}` : "";

      const newRequest: ServiceRequest = {
        id: requestId,
        userMessage,
        serviceType: "General Service",
        urgency: "medium",
        summary: userMessage,
        followUpQuestion: null,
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

      try {
        const response = await fetch(`${baseUrl}/api/ai/analyze`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: userMessage }),
        });

        if (!response.ok) throw new Error("Analysis failed");
        const data = await response.json();

        setRequests((prev) => {
          const updated = prev.map((r) =>
            r.id === requestId
              ? {
                  ...r,
                  serviceType: data.serviceType ?? r.serviceType,
                  urgency: data.urgency ?? r.urgency,
                  summary: data.summary ?? r.summary,
                  followUpQuestion: data.followUpQuestion ?? null,
                  status: "broadcasting" as const,
                }
              : r
          );
          persistRequests(updated);
          return updated;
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
          }
        }, 2500);
      } catch (_) {
        setRequests((prev) => {
          const updated = prev.map((r) =>
            r.id === requestId ? { ...r, status: "receiving_offers" as const } : r
          );
          persistRequests(updated);
          return updated;
        });
      } finally {
        setIsAnalyzing(false);
      }

      return requestId;
    },
    [isAnalyzing, persistRequests]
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

  const clearConversations = useCallback(() => {
    setConversations([]);
    persistConversations([]);
  }, [persistConversations]);

  const getActiveRequest = useCallback((): ServiceRequest | null => {
    if (!activeRequestId) return null;
    return requests.find((r) => r.id === activeRequestId) ?? null;
  }, [activeRequestId, requests]);

  const findOrCreateConversation = useCallback(
    (params: FindOrCreateConversationParams): Conversation => {
      const { requestId, offerId, providerName, serviceType, isVerified } = params;
      let found: Conversation | undefined;

      setConversations((prev) => {
        found = prev.find(
          (c) => c.requestId === requestId && c.providerId === offerId
        );
        if (found) return prev;

        const newConv: Conversation = {
          id: generateId(),
          providerId: offerId,
          providerName,
          providerInitials: providerName.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase(),
          serviceCategory: serviceType,
          requestId,
          lastMessage: undefined,
          lastMessageAt: undefined,
          unreadCount: 0,
          isVerified,
          createdAt: new Date().toISOString(),
        };
        found = newConv;
        const updated = [newConv, ...prev];
        persistConversations(updated);
        return updated;
      });

      return found!;
    },
    [persistConversations]
  );

  const markConversationRead = useCallback(
    (conversationId: string) => {
      setConversations((prev) => {
        const updated = prev.map((c) =>
          c.id === conversationId ? { ...c, unreadCount: 0 } : c
        );
        persistConversations(updated);
        return updated;
      });
    },
    [persistConversations]
  );

  const addOfferToRequest = useCallback(
    (requestId: string, offer: BusinessOffer) => {
      setRequests((prev) => {
        const updated = prev.map((r) =>
          r.id === requestId ? { ...r, offers: [...r.offers, offer] } : r
        );
        persistRequests(updated);
        return updated;
      });
    },
    [persistRequests]
  );

  const updateConversationMessage = useCallback(
    (requestId: string, message: string) => {
      setConversations((prev) => {
        const updated = prev.map((c) =>
          c.requestId === requestId
            ? { ...c, lastMessage: message, lastMessageAt: new Date().toISOString() }
            : c
        );
        persistConversations(updated);
        return updated;
      });
    },
    [persistConversations]
  );

  return (
    <TorchyContext.Provider
      value={{
        requests,
        messages,
        conversations,
        activeRequestId,
        isAnalyzing,
        addMessage,
        sendRequest,
        acceptOffer,
        cancelRequest,
        clearMessages,
        clearConversations,
        getActiveRequest,
        findOrCreateConversation,
        markConversationRead,
        updateConversationMessage,
        addOfferToRequest,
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
