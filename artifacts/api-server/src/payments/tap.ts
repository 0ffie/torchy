import type {
  PaymentProvider,
  CreatePaymentInput,
  PaymentResult,
  ConfirmPaymentInput,
  ConfirmResult,
  RefundInput,
  RefundResult,
} from "./types";

export class TapProvider implements PaymentProvider {
  async createPayment(_input: CreatePaymentInput): Promise<PaymentResult> {
    return {
      status: "unavailable",
      message: "Tap Payments credentials not configured",
    };
  }

  async confirmPayment(_input: ConfirmPaymentInput): Promise<ConfirmResult> {
    return {
      status: "unavailable",
      message: "Tap Payments credentials not configured",
    };
  }

  async refundPayment(_input: RefundInput): Promise<RefundResult> {
    return {
      status: "unavailable",
      message: "Tap Payments credentials not configured",
    };
  }
}
