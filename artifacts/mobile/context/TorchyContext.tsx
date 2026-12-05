import AsyncStorage from "@react-native-async-storage/async-storage";
import type { CustomerStatus } from "@/types";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useAuth } from "./AuthContext";
import { BASE_URL, buildApiClient } from "@/lib/api";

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
  status?: string;
  createdAt?: string;
}

export interface ServiceRequest {
  id: string;
  userMessage: string;
  serviceType: string;
  urgency: Urgency;
  summary: string;
  followUpQuestion: string | null;
  status:
    | "analyzing"
    | "broadcasting"
    | "receiving_offers"
    | "accepted"
    | "in_progress"
    | "completed"
    | "cancelled"
     | "expired"
    | "scheduled";
  offers: BusinessOffer[];
  acceptedOfferId?: string;
  expiresAt: string;
  cancelledAt?: string | null;
  /** Customer-facing status derived by the server from the request, offer and job workflows. */
  displayStatus?: CustomerStatus;
  jobId?: string | null;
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
  acceptOffer: (requestId: string, offerId: string) => Promise<{ jobId: string } | null>;
  cancelRequest: (requestId: string) => Promise<void>;
  clearMessages: () => void;
  clearConversations: () => void;
  getActiveRequest: () => ServiceRequest | null;
  findOrCreateConversation: (params: FindOrCreateConversationParams) => Conversation;
  markConversationRead: (conversationId: string) => void;
  updateConversationMessage: (requestId: string, message: string) => void;
  updateRequestOffers: (requestId: string, offers: BusinessOffer[]) => void;
  refreshRequests: () => Promise<void>;
}

const TorchyContext = createContext<TorchyContextValue | null>(null);

const MESSAGES_KEY = "torchy_messages_v2";
const CONVERSATIONS_KEY = "torchy_conversations_guest";

function generateId(): string {
  return Date.now().toString() + Math.random().toString(36).substring(2, 9);
}

export function TorchyProvider({ children }: { children: React.ReactNode }) {
  const { accessToken } = useAuth();

  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeRequestId, setActiveRequestId] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const accessTokenRef = useRef(accessToken);
  accessTokenRef.current = accessToken;

  useEffect(() => {
    (async () => {
      try {
        const [storedMessages, storedConversations] = await Promise.all([
          AsyncStorage.getItem(MESSAGES_KEY),
          AsyncStorage.getItem(CONVERSATIONS_KEY),
        ]);
        if (storedMessages) setMessages(JSON.parse(storedMessages));
        if (storedConversations) setConversations(JSON.parse(storedConversations));
      } catch (_) {}
    })();
  }, []);

  const loadRequests = useCallback(async (token: string) => {
    const api = buildApiClient(token);
    try {
      const data = await api.get<ServiceRequest[]>("/requests");
      setRequests(data);
      const active = data.find(
        (r) => r.status === "receiving_offers" || r.status === "broadcasting"
      );
      setActiveRequestId(active?.id ?? null);
    } catch (_) {}
  }, []);

  useEffect(() => {
    if (accessToken) {
      loadRequests(accessToken);
    } else {
      setRequests([]);
      setActiveRequestId(null);
    }
  }, [accessToken, loadRequests]);

  const refreshRequests = useCallback(async () => {
    if (accessTokenRef.current) {
      await loadRequests(accessTokenRef.current);
    }
  }, [loadRequests]);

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
      const token = accessTokenRef.current;
      if (!token) throw new Error("Not authenticated");
      if (isAnalyzing) {
        return activeRequestId ?? generateId();
      }
      setIsAnalyzing(true);

      const api = buildApiClient(token);

      try {
        const created = await api.post<ServiceRequest>("/requests", {
          description: userMessage,
          category: "General Service",
          urgency: "medium",
        });

        setRequests((prev) => [created, ...prev]);
        setActiveRequestId(created.id);

        fetch(`${BASE_URL}/api/ai/analyze`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ message: userMessage }),
        })
          .then((r) => r.json())
          .then(async (analysis) => {
            const updated = await api.patch<ServiceRequest>(`/requests/${created.id}`, {
              category: analysis.serviceType ?? "General Service",
              summary: analysis.summary ?? userMessage,
              urgency: analysis.urgency ?? "medium",
              status: "receiving_offers",
            });
            setRequests((prev) =>
              prev.map((r) => (r.id === created.id ? updated : r))
            );
          })
          .catch(() => {});

        return created.id;
      } finally {
        setIsAnalyzing(false);
      }
    },
    [isAnalyzing, activeRequestId]
  );

  const acceptOffer = useCallback(
    async (requestId: string, offerId: string): Promise<{ jobId: string } | null> => {
      const token = accessTokenRef.current;
      if (!token) throw new Error("Not authenticated");
      const api = buildApiClient(token);
      const result = await api.post<{ job: { id: string }; acceptedOfferId: string }>(
        `/offers/${offerId}/accept`
      );
      setRequests((prev) =>
        prev.map((r) =>
          r.id === requestId
            ? { ...r, status: "accepted" as const, acceptedOfferId: offerId }
            : r
        )
      );
      return { jobId: result.job.id };
    },
    []
  );

  const cancelRequest = useCallback(async (requestId: string) => {
    const token = accessTokenRef.current;
    if (!token) throw new Error("Not authenticated");

    const api = buildApiClient(token);
    const cancelled = await api.post<ServiceRequest>(`/requests/${requestId}/cancel`);
    setRequests((prev) =>
      prev.map((request) => (request.id === requestId ? cancelled : request))
    );
    setActiveRequestId((current) => (current === requestId ? null : current));
  }, []);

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
          providerInitials: providerName
            .split(" ")
            .map((w) => w[0])
            .slice(0, 2)
            .join("")
            .toUpperCase(),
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

  const updateRequestOffers = useCallback(
    (requestId: string, newOffers: BusinessOffer[]) => {
      setRequests((prev) =>
        prev.map((r) => (r.id === requestId ? { ...r, offers: newOffers } : r))
      );
    },
    []
  );

  const updateConversationMessage = useCallback(
    (requestId: string, message: string) => {
      setConversations((prev) => {
        const updated = prev.map((c) =>
          c.requestId === requestId
            ? {
                ...c,
                lastMessage: message,
                lastMessageAt: new Date().toISOString(),
              }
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
        updateRequestOffers,
        refreshRequests,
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
