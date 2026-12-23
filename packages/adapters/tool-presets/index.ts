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
  scope?: string;
}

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
  { id: 'notion', name: 'Notion', address: 'https://mcp.notion.com/mcp', auth: 'oauth' },
  { id: 'todoist', name: 'Todoist', address: 'https://ai.todoist.net/mcp', auth: 'oauth' },
  {
    id: 'treg',
    name: 'Treg',
    address: 'https://treg.to/mcp/',
    auth: 'key',
    keyAt: 'https://treg.to/',
  },
];
