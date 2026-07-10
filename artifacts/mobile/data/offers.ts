import type { MockOffer } from "@/types";

export const MOCK_OFFERS: MockOffer[] = [
  {
    id: "offer-1",
    requestId: "demo",
    isBestMatch: true,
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
    price: 120,
    currency: "QAR",
    etaMinutes: 20,
    message:
      "Hello! We can fix this quickly. Our plumber is approximately 20 minutes away from your location.",
    included: [
      "Fix the leak",
      "Inspect connected pipes",
      "Test water flow",
      "Clean the work area",
    ],
  },
  {
    id: "offer-2",
    requestId: "demo",
    provider: {
      id: "p2",
      name: "AquaFlow Services",
      initials: "AQ",
      rating: 4.6,
      reviewCount: 180,
      isVerified: true,
      distance: "3.7 km",
      category: "Plumbing",
    },
    price: 95,
    currency: "QAR",
    etaMinutes: 45,
    message:
      "We offer the best rates in the area. Our team will arrive fully equipped to handle any leak.",
    included: [
      "Diagnose and fix leak",
      "Pipe inspection",
      "Work area cleanup",
    ],
  },
  {
    id: "offer-3",
    requestId: "demo",
    provider: {
      id: "p3",
      name: "PlumbPro",
      initials: "PP",
      rating: 4.9,
      reviewCount: 220,
      isVerified: true,
      distance: "4.1 km",
      category: "Plumbing",
    },
    price: 150,
    currency: "QAR",
    etaMinutes: 10,
    message:
      "Top-rated plumber in your area. Fastest arrival guaranteed. Premium quality service.",
    included: [
      "Emergency leak repair",
      "Full pipe inspection",
      "Water flow test",
      "Work area cleanup",
      "90-day warranty",
    ],
  },
  {
    id: "offer-4",
    requestId: "demo",
    provider: {
      id: "p4",
      name: "City Plumbers",
      initials: "CP",
      rating: 4.5,
      reviewCount: 142,
      isVerified: false,
      distance: "1.8 km",
      category: "Plumbing",
    },
    price: 85,
    currency: "QAR",
    etaMinutes: 35,
    message:
      "Affordable and reliable. We've been serving the city for over 10 years.",
    included: [
      "Fix the leak",
      "Basic pipe check",
    ],
  },
];

export const OFFER_WHY_CHOOSE = [
  { icon: "shield", label: "Verified business" },
  { icon: "zap", label: "Fast response" },
  { icon: "star", label: "Highly rated" },
  { icon: "dollar-sign", label: "Transparent pricing" },
];
