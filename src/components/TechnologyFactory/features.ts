// Feature flags for the factory scene. Flip a default to false to restore the
// original behaviour exactly. For a quick comparison without a rebuild, add
// ?droneLife=0 or ?droneLife=1 to the page URL.
const defaults = {
  // Blinks, weight in flight, eyes with intent, and reactions to the visitor.
  droneLife: true,
};

function override(name: string): boolean | null {
  if (typeof window === "undefined") return null;
  const value = new URLSearchParams(window.location.search).get(name);
  return value === "1" ? true : value === "0" ? false : null;
}

export type Features = Record<keyof typeof defaults, boolean>;

export const features = Object.fromEntries(
  Object.entries(defaults).map(([name, value]) => [
    name,
    override(name) ?? value,
  ])
) as Features;
