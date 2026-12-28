/** The page where a place written in words shows on a map. Nothing is sent before the person opens it. */
export const mapPage = (place: string): string =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;
