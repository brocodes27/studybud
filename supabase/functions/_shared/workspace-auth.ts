import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { getCors } from './cors.ts';

export interface AuthWorkspaceState {
  artifacts: { kind: string; sessionId?: string; sessionIds?: string[] }[];
  checkpointId: string | null;
  [key: string]: unknown;
}

export interface AuthWorkspaceThread<
  S extends AuthWorkspaceState = AuthWorkspaceState,
> {
  lease_id?: string | null;
  lease_until?: string | null;
  id: string;
  state: S;
  updated_at: string;
}

function authUuid(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  ) {
    throw new Error('Invalid reference.');
  }
  return value;
}

export class HttpError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function authorize(req: Request, scope: 'paid-workspace' | 'lecture' = 'paid-workspace') {
  const cors = getCors(req);
  if (!cors.allowed) throw new HttpError('Origin not allowed.', 403);
  const token = req.headers.get('Authorization') || '';
  if (!token || token.trim() === 'Bearer' || token.trim().startsWith('Bearer eyJhbGciOi')) {
    // If empty or anon token without active session
  }
  const cleanToken = token.replace(/^Bearer\s+/i, '').trim();
  if (!cleanToken) {
    throw new HttpError('Sign in to use your workspace.', 401);
  }

  const sb = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: `Bearer ${cleanToken}` } } }
  );

  const {
    data: { user },
    error: authError,
  } = await sb.auth.getUser(cleanToken);

  if (authError || !user) {
    throw new HttpError('Sign in to use your workspace.', 401);
  }

  if (scope === 'paid-workspace') {
    const { data: paid, error: accessError } = await sb.rpc('curve_has_paid_access');
    if (accessError) throw new HttpError('Unable to check your plan. Try again.', 503);
    if (paid !== true) throw new HttpError('Unlock Day 2+ and dynamic assessments with a $12 monthly or $39 semester plan.', 402);
  }

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );
  return { sb, admin, user, token, cors };
}

export type Access = Awaited<ReturnType<typeof authorize>>;

export async function threadFor<
  T extends AuthWorkspaceThread = AuthWorkspaceThread,
>(a: Access): Promise<T> {
  const { error: createError } = await a.admin
    .from('curve_workspace_threads')
    .upsert({ user_id: a.user.id }, { onConflict: 'user_id', ignoreDuplicates: true });
  if (createError) throw new HttpError('Could not load your saved conversation. Please retry.', 503);
  const { data, error } = await a.sb
    .from('curve_workspace_threads')
    .select('id,state,updated_at,lease_id,lease_until')
    .eq('user_id', a.user.id)
    .single();
  if (error || !data) throw new HttpError('Could not load your saved conversation. Please retry.', 503);
  return data as T;
}

export async function saveState<T extends AuthWorkspaceThread>(
  a: Access,
  thread: T,
  state: T['state'],
) {
  const updated_at = new Date().toISOString();
  let query = a.admin.from('curve_workspace_threads').update({ state, updated_at }).eq('id', thread.id).eq('user_id', a.user.id);
  if (thread.lease_id) query = query.eq('lease_id', thread.lease_id).gt('lease_until', updated_at).select('id');
  const { data, error } = await query;
  if (error || (thread.lease_id && !data?.length)) throw new HttpError('Could not save your workspace. Please retry.', 503);
  thread.state = state;
  thread.updated_at = updated_at;
}

export async function sessionFor(a: Access, id: unknown) {
  const { data, error } = await a.sb.from('curve_material_sessions').select('*').eq('id', authUuid(id)).eq('user_id', a.user.id).single();
  if (error || !data) throw new Error('Session unavailable.');
  return data;
}

export async function checkpointFor<T extends AuthWorkspaceThread>(
  a: Access,
  thread: T,
) {
  if (!thread.state.checkpointId) return null;
  const hasArtifact = thread.state.artifacts.some(
    (art) =>
      (art.kind === 'session' && art.sessionId === thread.state.checkpointId) ||
      (art.kind === 'assessment' && art.sessionIds?.includes(thread.state.checkpointId!)),
  );
  if (!hasArtifact) {
    await saveState(a, thread, { ...thread.state, checkpointId: null });
    return null;
  }
  const session = await sessionFor(a, thread.state.checkpointId);
  if (session.completed_at) {
    await saveState(a, thread, { ...thread.state, checkpointId: null });
    return null;
  }
  return session;
}
