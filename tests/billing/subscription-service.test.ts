import { describe, expect, it, vi } from "vitest";
import { applyImmediateChange, previewPlanChange } from "@/lib/billing/subscription-service";
import { getStripeClient } from "@/lib/billing/stripe";
import { priceIdForSelection, selectionForPriceId } from "@/lib/billing/price-ids";

vi.mock("@/lib/billing/stripe", () => ({ getStripeClient: vi.fn() }));
vi.mock("@/lib/billing/price-ids", () => ({
  priceIdForSelection: vi.fn(),
  selectionForPriceId: vi.fn()
}));

describe("Stripe plan change proration", () => {
  it.each(["monthly", "annual"] as const)("uses matching timing for the preview and the change to %s", async (interval) => {
    const subscription = {
      id: "sub_1",
      items: { data: [{ id: "si_1", price: { id: "price_starter_monthly", recurring: { interval: "month" } } }] }
    } as never;
    const createPreview = vi.fn().mockResolvedValue({ amount_due: 1000, currency: "eur" });
    const update = vi.fn();
    vi.mocked(getStripeClient).mockReturnValue({
      subscriptions: { retrieve: vi.fn().mockResolvedValue(subscription), update },
      invoices: { createPreview }
    } as never);
    vi.mocked(selectionForPriceId).mockReturnValue({ plan: "starter", interval: "monthly" });
    vi.mocked(priceIdForSelection).mockReturnValue("price_operations");

    const preview = await previewPlanChange({ stripe_subscription_id: "sub_1" } as never, "operations", interval);
    if (preview.prorationDate === undefined) throw new Error("Expected an immediate change preview");
    await applyImmediateChange(subscription, "operations", interval, preview.prorationDate);

    const timing = interval === "monthly"
      ? { proration_date: preview.prorationDate }
      : { billing_cycle_anchor: "now" };
    const excluded = interval === "monthly" ? "billing_cycle_anchor" : "proration_date";
    const previewParams = createPreview.mock.calls[0][0].subscription_details;
    const updateParams = update.mock.calls[0][1];
    expect(previewParams).toMatchObject(timing);
    expect(updateParams).toMatchObject(timing);
    expect(previewParams).not.toHaveProperty(excluded);
    expect(updateParams).not.toHaveProperty(excluded);
  });
});
