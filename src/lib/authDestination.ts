export function authDestination(next?: string | null): string {
  if (
    next &&
    (next === "/lecture-notebook" ||
      /^\/onboarding(?:\?step=quiz)?$/.test(next) ||
      /^\/paths(?:\/[0-9a-f-]{36})?$/i.test(next) ||
      /^\/c\/[0-9a-f-]{36}$/i.test(next) ||
      /^\/(subscription|pricing)(\?(plan=(monthly|semester)|checkout=returned))?$/.test(next))
  ) {
    return next;
  }
  return "/";
}
