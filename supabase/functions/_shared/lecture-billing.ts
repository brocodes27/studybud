import { passPrice, type PassPlan } from "./curve-billing.ts";

// The identifiers are public Dodo catalog entries. Test mode uses its own catalog.
const liveProducts = {
  monthly: "pdt_0NsKqX1fnU7PngtbNFAl0",
  semester: "pdt_0NsKqX4CwW6zjhKFnEE5R",
};
export function lectureProduct(plan: PassPlan, env: (name: string) => string | undefined) {
  return env(plan === "monthly" ? "DODO_LECTURE_MONTHLY_ID" : "DODO_LECTURE_SEMESTER_ID") ||
    (env("DODO_TEST_MODE") === "true" ? undefined : liveProducts[plan]);
}
export function validLectureProduct(product: any, plan: PassPlan) {
  const price = product?.price;
  return product?.is_recurring === true && price?.type === "recurring_price" &&
    price.currency === "USD" && price.price === passPrice[plan] &&
    price.payment_frequency_interval === "Month" && price.payment_frequency_count === (plan === "monthly" ? 1 : 4) &&
    price.trial_period_days === 7 && !price.trial_payment_method_optional && !price.trial_amount &&
    !price.discount && !price.discount_bps;
}
export function dodoLink(value: unknown) {
  const url = new URL(String(value));
  if (url.protocol !== "https:" || !url.hostname.endsWith(".dodopayments.com"))
    throw new Error("Invalid billing redirect");
  return url.href;
}
