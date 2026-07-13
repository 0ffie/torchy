import type { PaymentMethod, PaymentProvider } from "./types";
import { CashProvider } from "./cash";
import { TapProvider } from "./tap";

export * from "./types";

export function getProvider(method: PaymentMethod): PaymentProvider {
  switch (method) {
    case "cash":
      return new CashProvider();
    case "tap":
    case "apple_pay":
    case "card":
    case "google_pay":
      return new TapProvider();
    default: {
      const _exhaustive: never = method;
      return new TapProvider();
    }
  }
}
