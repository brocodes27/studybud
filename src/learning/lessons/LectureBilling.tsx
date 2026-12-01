import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Check, CreditCard, FileText, AudioLines, MessagesSquare } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../contexts/AuthContext";
import { passPrice, type PassPlan } from "../../../supabase/functions/_shared/curve-billing";
import { openLectureBilling } from "../../hooks/usePayment";
import "./lecture-billing.css";

type Access = {
  member: boolean; firstUsed: boolean; trialUsed: boolean; portal: boolean; legacy: boolean;
  status: string | null; plan: PassPlan | null; trialEnd: string | null; periodEnd: string | null; cancelling: boolean;
};
const plans = [
  {id: "monthly", name: "Monthly", cadence: "every month"},
  {id: "semester", name: "Semester", cadence: "every four months"},
] as const;
const usd = (cents: number) => new Intl.NumberFormat("en-US", {style:"currency",currency:"USD",minimumFractionDigits: cents % 100 ? 2 : 0}).format(cents / 100);
const date = (iso: string) => new Date(iso).toLocaleDateString(undefined,{day:"numeric",month:"long",year:"numeric"});

export function LectureBilling() {
  const { user } = useAuth();
  const [query] = useSearchParams();
  const returned = query.get("checkout") === "returned";
  const [plan, setPlan] = useState<PassPlan>(query.get("plan") === "semester" ? "semester" : "monthly");
  const [access, setAccess] = useState<Access | null>(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(returned);
  const retry = useCallback(() => setRefresh(n => n + 1), []);
  useEffect(() => {
    if (!user) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    async function check() {
      const { data, error } = await supabase.rpc("curve_lecture_access");
      if (stopped) return;
      if (error || !data) setError("Couldn’t check your access. Please try again.");
      else { setAccess(data); setError(""); }
      if (returned && !data?.member && ++attempts < 12) timer = setTimeout(check, 4000);
      else setWaiting(false);
    }
    void check();
    window.addEventListener("focus", retry);
    return () => { stopped = true; clearTimeout(timer); window.removeEventListener("focus", retry); };
  }, [user?.id, returned, refresh, retry]);

  async function open(action: "checkout" | "portal") {
    if (busy) return;
    setBusy(true); setError("");
    try {
      window.location.assign(await openLectureBilling(action === "portal" ? {action} : {plan,trial:!access?.trialUsed}));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Billing is temporarily unavailable.");
      setBusy(false);
    }
  }

  const active = access?.member;
  const inTrial = active && access?.trialEnd && Date.parse(access.trialEnd) > Date.now();
  const needsFirst = !user || (access && !access.firstUsed && !access.trialUsed);
  const selected = plans.find(p => p.id === plan)!;
  const manage = !!access?.portal && (active || ["on_hold","paused","past_due"].includes(access.status || ""));
  const trial = !access?.trialUsed;
  const amount = usd(passPrice[plan]);
  return <main className="lecture-billing">
    <div className="billing-content">
      <header className="billing-intro">
        <h1>{active ? "Your plan" : "Lecture plans"}</h1>
        <p>{active ? "Your access to Curve’s visual tutor." : "Your first lesson is free. Keep learning with a seven-day trial after that."}</p>
      </header>
      {active || manage ? <section className="billing-membership">
        <CreditCard size={22} aria-hidden="true" />
        <h2>{access?.legacy && !access.portal ? "Lecture pass" : (plans.find(p=>p.id===access?.plan)?.name || "Lecture") + " plan"}</h2>
        <p>{access?.cancelling && access.periodEnd ? "Access ends on " + date(access.periodEnd) + "." :
          inTrial && access?.trialEnd && access.plan ? "Your free trial ends on " + date(access.trialEnd) + ". The next charge is " + usd(passPrice[access.plan]) + " plus applicable taxes." :
          active && access?.periodEnd ? (access.legacy ? "Access through " : "Next billing date: ") + date(access.periodEnd) + "." :
          "Open billing to review your payment method and subscription status."}</p>
        <div className="billing-actions"><Link className="billing-primary" to="/">Open workspace <ArrowRight size={16}/></Link>
        {access?.portal && <button className="billing-link" disabled={busy} onClick={()=>void open("portal")}>Manage billing or cancel</button>}</div>
      </section> : <>
        <fieldset className="billing-options"><legend className="sr-only">Billing interval</legend>
          {plans.map(p => <label key={p.id} className={plan === p.id ? "chosen" : ""}>
            <input type="radio" name="billing-interval" checked={plan === p.id} onChange={()=>setPlan(p.id)}/>
            <span className="billing-plan-label">{p.name}<span className="billing-radio">{plan === p.id && <Check size={13}/>}</span></span>
            <strong>{usd(passPrice[p.id])}</strong><span className="billing-cadence">USD · {p.cadence}</span>
          </label>)}
        </fieldset>
        <ul className="billing-features">
          <li><AudioLines/>Narrated, interactive lectures on your topics</li>
          <li><FileText/>Lectures from your PDFs, synced to the source pages</li>
          <li><MessagesSquare/>Follow-up questions and saved lesson revisions</li>
        </ul>
        <div className="billing-checkout">
        {returned && !active && <p role="status">{waiting ? "Checking your subscription with Dodo…" : "Subscription activation hasn’t been confirmed yet."} <button className="billing-link" onClick={retry}>Check again</button></p>}
        {needsFirst ? <><Link className="billing-primary" to={user ? "/" : "/auth"}>Create my free lesson <ArrowRight size={16}/></Link>
          <p>Your first lesson needs no card. A seven-day trial requires a card and renews at the selected price unless cancelled.</p></> :
          <><button className="billing-primary" disabled={!access || busy || waiting} onClick={()=>void open("checkout")}>
            {busy ? "Opening checkout…" : !access ? "Checking access…" : trial ? "Start seven-day free trial" : "Subscribe for " + amount} <ArrowRight size={16}/></button>
          <p>{trial ? "Card required. After seven days, Dodo charges " : "Dodo charges "}{amount} {selected.cadence} plus applicable taxes until cancelled. {trial && "Cancel before the trial ends to avoid the first charge."}</p></>}
        {access?.portal && <button className="billing-link" onClick={()=>void open("portal")}>Manage billing</button>}
        </div>
      </>}
      {error && <p className="billing-error" role="alert">{error} <button className="billing-link" onClick={retry}>Refresh billing</button></p>}
    </div>
  </main>;
}
