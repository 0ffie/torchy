import { db, payments } from "@workspace/db";
import { eq } from "drizzle-orm";
import type {
  PaymentProvider,
  CreatePaymentInput,
  PaymentResult,
  ConfirmPaymentInput,
  ConfirmResult,
  RefundInput,
  RefundResult,
} from "./types";

export class CashProvider implements PaymentProvider {
  async createPayment(input: CreatePaymentInput): Promise<PaymentResult> {
    const [payment] = await db
      .insert(payments)
      .values({
        jobId: input.jobId,
        amount: input.amount,
        currency: input.currency,
        status: "pending",
        provider: "cash",
        method: input.method,
      })
      .returning();

    return { status: "created", paymentId: payment!.id };
  }

  async confirmPayment(input: ConfirmPaymentInput): Promise<ConfirmResult> {
    await db
      .update(payments)
      .set({ status: "paid", updatedAt: new Date() })
      .where(eq(payments.id, input.paymentId));

    return { status: "paid" };
  }

  async refundPayment(input: RefundInput): Promise<RefundResult> {
    await db
      .update(payments)
      .set({ status: "refunded", updatedAt: new Date() })
      .where(eq(payments.id, input.paymentId));

    return { status: "refunded" };
  }
}
