/** Persist the latest tab without making navigation wait for earlier saves. */
export function createTabSelectionQueue(
  save: (id: string | null) => Promise<unknown>,
  onError: (error: unknown, id: string | null) => void,
) {
  let pending: { id: string | null } | undefined;
  let running: Promise<void> | undefined;
  let failure: unknown;
  function select(id: string | null) {
    pending = { id };
    failure = undefined;
    if (running) return;
    running = (async () => {
      while (pending) {
        const selection = pending;
        pending = undefined;
        try {
          await save(selection.id);
          failure = undefined;
        } catch (error) {
          if (!pending) {
            failure = error;
            onError(error, selection.id);
          }
        }
      }
      running = undefined;
    })();
  }
  return {
    select,
    clearPending() { pending = undefined; },
    get pending() { return !!running; },
    async flush() {
      await running;
      if (failure) throw failure;
    },
  };
}
