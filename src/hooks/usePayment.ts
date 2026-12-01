import { supabase } from "../lib/supabase";
import type { PassPlan } from "../../supabase/functions/_shared/curve-billing";
export type CurvePlan = PassPlan;

export async function openLectureBilling(input: {action:"portal"} | {plan:CurvePlan;trial:boolean}):Promise<string> {
  const {data,error} = await supabase.functions.invoke("create-dodo-payment", {body:input});
  if (error) {
    const details = await error.context?.json?.().catch(()=>null);
    throw new Error(details?.error || "Could not open Dodo billing. Please retry.");
  }
  if (!data?.url) throw new Error("Billing did not return a checkout link.");
  return data.url;
}

// Older entry points must show the recurring terms before sending anyone to Dodo.
export function usePayment() {
  const isLoadingPayment = false;
  const createPayment = async (plan: CurvePlan = "monthly") => "/subscription?plan=" + plan;
  const initiatePayment = async (plan: CurvePlan = "monthly") => window.location.assign(await createPayment(plan));
  return {createPayment, initiatePayment, isLoadingPayment, paymentUrl:null};
}
