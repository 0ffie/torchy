import type { MockMessage, ChatEntry } from "@/types";

export const MOCK_MESSAGES: MockMessage[] = [
  {
    id: "msg-1",
    provider: {
      id: "p1",
      name: "FixIt Plumbing",
      initials: "FP",
      rating: 4.8,
      reviewCount: 230,
      isVerified: true,
      distance: "2.3 km",
      category: "Plumbing",
    },
    lastMessage: "On my way! I'll be there in about 18 minutes.",
    timestamp: "2m ago",
    unreadCount: 2,
    serviceCategory: "Plumbing",
  },
  {
    id: "msg-2",
    provider: {
      id: "p5",
      name: "CleanPro",
      initials: "CP",
      rating: 4.7,
      reviewCount: 310,
      isVerified: true,
      distance: "1.2 km",
      category: "Cleaning",
    },
    lastMessage: "Your appointment is confirmed for tomorrow at 10 AM.",
    timestamp: "1h ago",
    unreadCount: 0,
    serviceCategory: "Cleaning",
  },
  {
    id: "msg-3",
    provider: {
      id: "p6",
      name: "CoolTech AC",
      initials: "CT",
      rating: 4.6,
      reviewCount: 190,
      isVerified: true,
      distance: "3.1 km",
      category: "AC Repair",
    },
    lastMessage: "The AC unit has been serviced. Please let me know if you have any issues.",
    timestamp: "2d ago",
    unreadCount: 0,
    serviceCategory: "AC Repair",
  },
];

export const MOCK_CHAT: ChatEntry[] = [
  {
    id: "c1",
    role: "provider",
    content: "On my way! I'll be there in about 18 minutes.",
    timestamp: "2:31 PM",
  },
  {
    id: "c2",
    role: "user",
    content: "Perfect, thank you.",
    timestamp: "2:32 PM",
  },
  {
    id: "c3",
    role: "provider",
    content: "I have all the tools needed to fix your sink. See you soon!",
    timestamp: "2:33 PM",
  },
];
