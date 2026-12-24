/** Makes one piece of a drawing something to touch (spec 054): `Drawing` hears it for all of them. */
export const part = (label: string) =>
  label.trim() ? { 'data-part': label.trim().slice(0, 120), role: 'button', tabIndex: 0 } : {};
