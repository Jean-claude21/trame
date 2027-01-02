/** A place of a tool as its page shows it. */
export interface Place {
  id: string;
  name: string;
  figure?: { value: number; unit: string };
  parts?: { id: string; name: string }[];
}
