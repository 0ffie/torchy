export type PaymentMethod = "cash" | "tap" | "apple_pay" | "card" | "google_pay";
export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";

export interface CreatePaymentInput {
  jobId: number;
  amount: number;
  currency: string;
  method: PaymentMethod;
  customerId: number;
}

export interface PaymentResult {
  status: "created" | "unavailable" | "error";
  paymentId?: number;
  message?: string;
}

export interface ConfirmPaymentInput {
  paymentId: number;
  businessId: number;
}

export interface ConfirmResult {
  status: "paid" | "unavailable" | "error";
  message?: string;
}

export interface RefundInput {
  paymentId: number;
}

export interface RefundResult {
  status: "refunded" | "unavailable" | "error";
  message?: string;
}

export interface PaymentProvider {
  createPayment(input: CreatePaymentInput): Promise<PaymentResult>;
  confirmPayment(input: ConfirmPaymentInput): Promise<ConfirmResult>;
  refundPayment(input: RefundInput): Promise<RefundResult>;
}
