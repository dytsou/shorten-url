import type { ShortenerController } from "../hooks/useShortener.ts";
import { buttonQuiet } from "../styles/button.ts";
import {
  addDestinationRow,
  destinationOn,
  destinationRow,
  fieldGroup,
  fieldHelp,
  sectionLabel,
} from "../styles/shorten-page.ts";

export function IpRuleFields({ shorten }: Readonly<{ shorten: ShortenerController }>) {
  return (
    <>
      <div className={String(fieldGroup)}>
        <span className={String(sectionLabel)}>IP rules</span>
        <p className={String(fieldHelp)}>
          Checked top to bottom. The first enabled range that matches goes to its destination.
          Visitors that match no enabled rule go to the default destination below.
        </p>
      </div>
      {shorten.rules.map((rule, index) => (
        <div className={String(destinationRow)} key={rule.id}>
          <input
            aria-label={`IP rule ${index + 1} address or range`}
            type="text"
            placeholder="203.0.113.0/24 or 2001:db8::/32"
            value={rule.cidr}
            onChange={(event) => shorten.updateRule(index, { cidr: event.target.value })}
          />
          <input
            aria-label={`IP rule ${index + 1} destination URL`}
            type="url"
            placeholder="https://example.com/vip"
            value={rule.url}
            onChange={(event) => shorten.updateRule(index, { url: event.target.value })}
          />
          <label className={String(destinationOn)}>
            <input
              type="checkbox"
              checked={rule.enabled}
              onChange={(event) => shorten.updateRule(index, { enabled: event.target.checked })}
            />
            On
          </label>
          <button
            className={String(buttonQuiet)}
            type="button"
            onClick={() => shorten.removeRule(index)}
          >
            Remove
          </button>
        </div>
      ))}
      <div className={String(addDestinationRow)}>
        <button className={String(buttonQuiet)} type="button" onClick={shorten.addRule}>
          + Add IP rule
        </button>
      </div>
      <div className={String(fieldGroup)}>
        <label htmlFor="fallback-url">Everyone else</label>
        <div className={String(destinationRow)}>
          <input
            id="fallback-url"
            type="url"
            placeholder="https://example.com/fallback"
            value={shorten.fallback}
            onChange={(event) => shorten.setFallback(event.target.value)}
          />
        </div>
      </div>
    </>
  );
}
