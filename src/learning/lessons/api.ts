import { supabase } from "../../lib/supabase";
export async function lessonRequest(
  operation: string,
  args: Record<string, unknown> = {},
) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new Error("Sign in to generate and save lessons.");
  const response = await fetch(
    `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/visual-lessons`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
        apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({ operation, ...args }),
      signal: AbortSignal.timeout(65000),
    },
  );
  let body;
  try {
    body = await response.json();
  } catch {
    throw new Error(
      "The lesson service returned an unreadable response. Please retry.",
    );
  }
  if (!response.ok)
    throw Object.assign(
      new Error(body.error || "The lesson service is unavailable."),
      { status: response.status },
    );
  return body;
}
