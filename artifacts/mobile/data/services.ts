import type { Service } from "@/types";

export const SERVICES: Service[] = [
  { id: "1", name: "Plumbing", icon: "droplet", color: "#246BFD", bgColor: "#EEF4FF" },
  { id: "2", name: "Electrical", icon: "zap", color: "#FFB020", bgColor: "#FFF8EC" },
  { id: "3", name: "Cleaning", icon: "wind", color: "#22C55E", bgColor: "#F0FDF4" },
  { id: "4", name: "Car Repair", icon: "tool", color: "#FF5A1F", bgColor: "#FFF0EB" },
  { id: "5", name: "AC Repair", icon: "thermometer", color: "#8B5CF6", bgColor: "#F5F3FF" },
  { id: "6", name: "Moving", icon: "package", color: "#EC4899", bgColor: "#FDF2F8" },
];

export const SUGGESTION_CHIPS: Array<{ emoji: string; text: string }> = [
  { emoji: "🚗", text: "My car won't start" },
  { emoji: "🧹", text: "I need someone to clean my apartment" },
  { emoji: "🎂", text: "I need a birthday cake tonight" },
];
