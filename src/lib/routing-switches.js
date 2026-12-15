import { log } from "./observability.js";

export const ROUTING_SWITCHES = Object.freeze({
  ab: Object.freeze({
    key: "shorten-ab-fallback",
    label: "A/B test links",
    summary: "A/B test links split visitors between destinations by weight.",
  }),
  ip: Object.freeze({
    key: "shorten-ip-fallback",
    label: "IP routing links",
    summary: "IP routing links send visitors to a destination by address range.",
  }),
});

export const SWITCH_KINDS = Object.freeze(Object.keys(ROUTING_SWITCHES));

const ROUTE_NORMALLY = Object.freeze({ forceFallback: false });
const ROUTE_TO_FALLBACK = Object.freeze({ forceFallback: true });
const EVALUATION_TIMEOUT_MS = 200;

export function switchProviderFlag(kind, forceFallback) {
  const { key, label, summary } = ROUTING_SWITCHES[kind];
  return {
    key,
    description: `${label} switch. ${summary} When enabled, every such link serves its fallback.`,
    enabled: forceFallback,
    default_variation: "normal",
    variations: { normal: ROUTE_NORMALLY, fallback: ROUTE_TO_FALLBACK },
    rules: [{ priority: 1, conditions: [], serve_variation: "fallback" }],
  };
}

export function switchIsForcedToFallback(providerFlags, kind) {
  const key = ROUTING_SWITCHES[kind].key;
  return providerFlags.some((flag) => flag?.key === key && flag.enabled === true);
}

export function createRoutingSwitches({ env, timeoutMs = EVALUATION_TIMEOUT_MS }) {
  return {
    async isOn(kind) {
      const binding = env?.FLAGS;
      if (!ROUTING_SWITCHES[kind] || typeof binding?.getObjectDetails !== "function") return true;
      let timer;
      try {
        const details = await Promise.race([
          binding.getObjectDetails(ROUTING_SWITCHES[kind].key, ROUTE_NORMALLY),
          new Promise((_, reject) => {
            timer = setTimeout(
              () => reject(new Error("Routing switch evaluation timed out")),
              timeoutMs
            );
          }),
        ]);
        return details?.value?.forceFallback !== true;
      } catch {
        log("warn", "routing_switch.unavailable", { switch: kind });
        return true;
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
