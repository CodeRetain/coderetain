import { store, useStore } from "./store";
import { DAY } from "../engine/scheduler";

// Thin view over the demo clock. now() lives on the store (it's persisted with
// the rest of the state); this just exposes it plus the time-travel controls.
export function useClock() {
  const { clockOffset } = useStore();
  return {
    now: store.now(),
    offsetDays: Math.round(clockOffset / DAY),
    advance: store.advance,
    reset: store.resetClock,
  };
}
