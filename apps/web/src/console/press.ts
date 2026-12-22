/** A row or card that opens something, by pointer or keyboard. */
export const openProps = (open: () => void) => ({
  tabIndex: 0,
  role: 'button' as const,
  onClick: open,
  onKeyDown: (e: React.KeyboardEvent) =>
    (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open()),
});
