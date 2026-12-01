-- A BEFORE trigger creates the free claim during INSERT. A VOLATILE helper
-- reads that claim with a fresh snapshot, including for INSERT ... RETURNING.
-- The caller still reads only its own claim through the existing RLS policy.
create function public.curve_owns_free_syllabus(p_material uuid, p_owner uuid)
returns boolean language plpgsql volatile security invoker set search_path = public as $$
begin
  return p_owner = auth.uid() and exists (
    select 1 from public.curve_free_syllabus_uploads f
    where f.user_id = auth.uid() and f.material_id = p_material
  );
end $$;
revoke all on function public.curve_owns_free_syllabus(uuid,uuid) from public, anon, authenticated;
grant execute on function public.curve_owns_free_syllabus(uuid,uuid) to authenticated, service_role;

drop policy curve_materials_paid on public.materials;
create policy curve_materials_paid on public.materials as restrictive for all to authenticated
using (
  coalesce(metadata->>'workspace','') <> 'curve'
  or (select public.curve_has_paid_access())
  or public.curve_owns_free_syllabus(id,owner_user_id)
)
with check (
  coalesce(metadata->>'workspace','') <> 'curve'
  or (select public.curve_has_paid_access())
  or public.curve_owns_free_syllabus(id,owner_user_id)
);
