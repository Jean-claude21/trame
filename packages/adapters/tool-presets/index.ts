/**
 * The tools offered by name (spec 048). Each is the service's own official address: any other one is
 * added the same way, by its address. `client` names an OAuth client Trame must bring itself.
 */
export interface ToolPreset {
  id: string;
  name: string;
  address: string;
  auth: 'oauth' | 'key';
  /** Where the person finds their key, when it takes one. */
  keyAt?: string;
  client?: 'google';
  /** What it needs to be let do, the one it cannot do without first. */
  scope?: string;
  /** Its action that carries others, and how it says what each one is (`Carrier` of the tools feature). */
  carrier?: {
    action: string;
    about(
      input: Record<string, unknown>,
    ): { name: string; ask: { action: string; input: Record<string, unknown> } } | null;
    reads(answer: string, input: Record<string, unknown>): boolean;
  };
}

/** Treg's `call` carries every endpoint of its catalogue; `catalog_get` says what one is. */
const tregCarrier: NonNullable<ToolPreset['carrier']> = {
  action: 'call',
  about: ({ endpoint_id: id }) =>
    typeof id === 'string' && id
      ? { name: id, ask: { action: 'catalog_get', input: { endpoint_id: id } } }
      : null,
  reads: (answer, input) => {
    try {
      const { endpoint: e } = JSON.parse(answer) as {
        endpoint?: { id?: string; kind?: string; method?: string; cost?: { type?: string } } | null;
      };
      // Another verb than its own, or files with it, would not be the reading it is described as.
      const verb = typeof input.method === 'string' ? input.method.toUpperCase() : e?.method;
      return (
        e?.id === input.endpoint_id &&
        e?.kind === 'data' &&
        e.cost?.type === 'free' &&
        verb === e.method &&
        !input.uploads
      );
    } catch {
      return false;
    }
  },
};

export const TOOL_PRESETS: ToolPreset[] = [
  {
    id: 'gmail',
    name: 'Gmail',
    address: 'https://gmailmcp.googleapis.com/mcp/v1',
    auth: 'oauth',
    client: 'google',
    scope:
      'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.compose',
  },
  {
    id: 'gcontacts',
    name: 'Google Contacts',
    address: 'https://people.googleapis.com/mcp/v1',
    auth: 'oauth',
    client: 'google',
    scope: 'https://www.googleapis.com/auth/contacts.readonly',
  },
  {
    id: 'gfiles',
    name: 'Google Drive',
    address: 'https://drivemcp.googleapis.com/mcp/v1',
    auth: 'oauth',
    client: 'google',
    scope:
      'https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/drive.file',
  },
  {
    id: 'gdocs',
    name: 'Google Docs',
    address: 'https://docsmcp.googleapis.com/mcp/v1',
    auth: 'oauth',
    client: 'google',
    scope: 'https://www.googleapis.com/auth/documents',
  },
  {
    id: 'gsheets',
    name: 'Google Sheets',
    address: 'https://sheetsmcp.googleapis.com/mcp/v1',
    auth: 'oauth',
    client: 'google',
    scope: 'https://www.googleapis.com/auth/spreadsheets',
  },
  {
    id: 'gtasks',
    name: 'Google Tasks',
    address: 'https://tasksmcp.googleapis.com/mcp/v1',
    auth: 'oauth',
    client: 'google',
    scope: 'https://www.googleapis.com/auth/tasks',
  },
  { id: 'notion', name: 'Notion', address: 'https://mcp.notion.com/mcp', auth: 'oauth' },
  { id: 'todoist', name: 'Todoist', address: 'https://ai.todoist.net/mcp', auth: 'oauth' },
  {
    id: 'treg',
    name: 'Treg',
    address: 'https://treg.to/mcp/',
    auth: 'key',
    keyAt: 'https://treg.to/',
    carrier: tregCarrier,
  },
];
