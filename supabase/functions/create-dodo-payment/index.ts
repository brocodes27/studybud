import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { getCors } from "../_shared/cors.ts";
import { isPassPlan } from "../_shared/curve-billing.ts";

import { lectureProduct, validLectureProduct, dodoLink } from "../_shared/lecture-billing.ts";

serve(async (req) => {
  const cors = getCors(req);
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors.headers, "Content-Type": "application/json" },
    });
  if (req.method === "OPTIONS")
    return new Response("ok", { headers: cors.headers });
  if (!cors.allowed) return json({ error: "Origin not allowed" }, 403);
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const authorization = req.headers.get("authorization") || "";
    const sb = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authorization } } },
    );
    const {
      data: { user },
    } = await sb.auth.getUser(authorization.replace(/^Bearer /i, ""));
    if (!user?.email)
      return json({ error: "Sign in again to choose your plan." }, 401);
    const { plan, action, trial } = await req.json();
    const { data: access, error: accessError } = await sb.rpc("curve_lecture_access");
    if (accessError || !access) return json({error: "Unable to check your billing status."}, 503);
    const key = Deno.env.get("DODO_PAYMENTS_API_KEY");
    if (!key || !Deno.env.get("DODO_PAYMENTS_WEBHOOK_KEY")) return json({error: "Billing is temporarily unavailable."}, 503);
    const base =
      Deno.env.get("DODO_TEST_MODE") === "true"
        ? "https://test.dodopayments.com"
        : "https://live.dodopayments.com";
    const headers = {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    };
    const origin = req.headers.get("origin") || "https://www.curveapp.tech";
    if (action === "portal") {
      const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
      const {data, error} = await admin.from("curve_lecture_memberships").select("customer_id")
        .eq("user_id",user.id).eq("activated",true).order("observed_at",{ascending:false}).limit(1).maybeSingle();
      if (error || !data) return json({error: "There is no subscription to manage."}, 409);
      const path = new URL(base + "/customers/" + encodeURIComponent(data.customer_id) + "/customer-portal/session");
      path.searchParams.set("send_email","false");
      path.searchParams.set("return_url",new URL("/subscription", origin).href);
      const portal = await fetch(path,{method:"POST",headers,signal:AbortSignal.timeout(15000)});
      if (!portal.ok) return json({error:"Could not open the billing portal. Please retry."},503);
      return json({url:dodoLink((await portal.json()).link)});
    }
    if (!isPassPlan(plan)) return json({error:"Choose a valid lecture plan."},400);
    if (access.member) return json({error:"You already have access. Open Manage billing to see your plan."},409);
    if (!access.firstUsed && !access.trialUsed) return json({error:"Create your first free lesson before starting a subscription."},409);
    const trialDays = access.trialUsed ? 0 : 7;
    if (trial !== (trialDays === 7)) return json({error:"Your trial eligibility changed. Refresh billing and confirm the current price."},409);
    if ((access.status === "on_hold" || access.status === "past_due" || access.status === "paused")) {
      return json({error:"Update your existing subscription in Manage billing."},409);
    }
    const productId = lectureProduct(plan, name => Deno.env.get(name));
    if (!productId) return json({error:"This lecture plan is unavailable."},503);
    const productResponse = await fetch(
      `${base}/products/${encodeURIComponent(productId)}`,
      { headers, signal: AbortSignal.timeout(15000) },
    );
    if (
      !productResponse.ok ||
      !validLectureProduct(await productResponse.json(), plan)
    )
      return json(
        {
          error:
            "This plan is temporarily unavailable. Please contact support.",
        },
        503,
      );
    const returnUrl = new URL("/subscription?checkout=returned", origin).href;
    const response = await fetch(`${base}/checkouts`, {
      method: "POST",
      headers,
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        product_cart: [{ product_id: productId, quantity: 1 }],
        customer: { email: user.email },
        return_url: returnUrl,
        cancel_url: new URL("/subscription", origin).href,
        allowed_payment_method_types: ["credit","debit"],
        feature_flags: { allow_customer_editing_email: false },
        ...(trialDays === 0 ? { subscription_data: { trial_period_days: 0 } } : {}),
        metadata: { user_id: user.id, plan, product_family: "curve_lectures" },
      }),
    });
    if (!response.ok)
      return json(
        { error: "Checkout is temporarily unavailable. Please try again." },
        502,
      );
    const data = await response.json();
    return json({ url: dodoLink(data.checkout_url) });
  } catch {
    return json({ error: "Unable to open checkout. Please try again." }, 503);
  }
});
