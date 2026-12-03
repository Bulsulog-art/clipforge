/**
 * Codes the checkout route sends back to /dashboard/billing instead of a raw
 * JSON page (CF-MW-6). The page looks the code up here, so the query string is
 * never echoed into the page.
 */
export const CHECKOUT_ERRORS = {
  invalid_product: "That product is not available.",
  plan_required: "Credit packs are for Plus members. Choose a plan first.",
  already_subscribed: "You already have Plus. To change plans, cancel your current plan first.",
  unavailable: "Web checkout is not available right now. Please try again shortly.",
  failed: "We could not start checkout. Please try again.",
} as const;

export type CheckoutErrorCode = keyof typeof CHECKOUT_ERRORS;

export function checkoutErrorMessage(code: unknown): string | null {
  if (typeof code !== "string") return null;
  return Object.prototype.hasOwnProperty.call(CHECKOUT_ERRORS, code)
    ? CHECKOUT_ERRORS[code as CheckoutErrorCode]
    : null;
}
