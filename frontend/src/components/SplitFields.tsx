import type { ShortenerController } from "../hooks/useShortener.ts";
import { fallbackWeight, MAX_WEIGHT } from "../lib/split.ts";
import { buttonQuiet } from "../styles/button.ts";
import {
  addDestinationRow,
  destinationOn,
  destinationRow,
  fieldGroup,
  fieldHelp,
  sectionLabel,
  weightField,
} from "../styles/shorten-page.ts";

export function SplitFields({ shorten }: Readonly<{ shorten: ShortenerController }>) {
  const remaining = fallbackWeight(shorten.destinations);

  return (
    <>
      <div className={String(fieldGroup)}>
        <span className={String(sectionLabel)}>Targets</span>
        <p className={String(fieldHelp)}>
          Weights are percentages of visitors. The fallback takes whatever the enabled destinations
          do not. Turning a destination off gives its share to the fallback.
        </p>
      </div>
      {shorten.destinations.map((destination, index) => (
        <div className={String(destinationRow)} key={destination.id}>
          <input
            aria-label={`Destination ${index + 1} URL`}
            type="url"
            placeholder="https://example.com/a"
            value={destination.url}
            onChange={(event) => shorten.updateDestination(index, { url: event.target.value })}
          />{" "}
          <label className={String(weightField)} data-weight>
            <input
              aria-label={`Destination ${index + 1} weight (%)`}
              type="number"
              min="1"
              max={MAX_WEIGHT}
              inputMode="numeric"
              placeholder="%"
              value={destination.weight}
              onChange={(event) => shorten.updateDestination(index, { weight: event.target.value })}
            />{" "}
            <span aria-hidden="true">%</span>
          </label>{" "}
          <label className={String(destinationOn)}>
            <input
              type="checkbox"
              checked={destination.enabled}
              onChange={(event) =>
                shorten.updateDestination(index, { enabled: event.target.checked })
              }
            />{" "}
            <span>On</span>
          </label>{" "}
          <button
            className={String(buttonQuiet)}
            type="button"
            onClick={() => shorten.removeDestination(index)}
          >
            Remove
          </button>
        </div>
      ))}
      <div className={String(addDestinationRow)}>
        <button className={String(buttonQuiet)} type="button" onClick={shorten.addDestination}>
          + Add destination
        </button>
      </div>
      <div className={String(fieldGroup)}>
        <label htmlFor="fallback-url">Fallback</label>
        <div className={String(destinationRow)}>
          <input
            id="fallback-url"
            type="url"
            placeholder="https://example.com/fallback"
            value={shorten.fallback}
            onChange={(event) => shorten.setFallback(event.target.value)}
          />{" "}
          <output
            aria-label="Fallback weight (%)"
            title="Set by the other destinations"
            data-over={remaining < 0 ? "" : undefined}
          >
            {remaining}%
          </output>
        </div>
      </div>
    </>
  );
}
