/**
 * Google Drive through its REST API, with the narrowest scope (`drive.file`): Trame sees only the
 * files and folders it created in the person's Drive. The shapes match the `DriveClient` port of
 * features/files; no Google type leaves this file.
 */
export interface GoogleDriveOptions {
  clientId: string;
  clientSecret: string;
  /** Where Google sends the person back, e.g. https://trame.example/auth/drive/callback */
  redirectUri: string;
  fetch?: typeof fetch;
}

const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';
const REVOKE = 'https://oauth2.googleapis.com/revoke';
const FILES = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER = 'application/vnd.google-apps.folder';
const SCOPES = ['openid', 'email', 'https://www.googleapis.com/auth/drive.file'];

export class DriveRefused extends Error {
  constructor(
    readonly status: number,
    readonly reason: string,
  ) {
    super(`drive refused (${status}): ${reason}`);
  }
}

function emailOf(idToken: string | undefined): string {
  const payload = idToken?.split('.')[1];
  if (!payload) return '';
  const json = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { email?: string };
  return json.email ?? '';
}

/** A Drive query literal: single quotes and backslashes escaped. */
const literal = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

export function googleDrive(options: GoogleDriveOptions) {
  const http = options.fetch ?? fetch;

  async function token(form: Record<string, string>) {
    const response = await http(TOKEN, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: options.clientId,
        client_secret: options.clientSecret,
        ...form,
      }),
    });
    const body = (await response.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      id_token?: string;
      error?: string;
    };
    if (!response.ok || !body.access_token)
      throw new DriveRefused(response.status, body.error ?? 'token');
    return body;
  }

  async function api<T>(access: string, url: string, init: RequestInit = {}): Promise<T> {
    const response = await http(url, {
      ...init,
      headers: { ...(init.headers ?? {}), authorization: `Bearer ${access}` },
    });
    if (!response.ok) throw new DriveRefused(response.status, await response.text());
    return (await response.json()) as T;
  }

  async function findFolder(
    access: string,
    name: string,
    parent: string | null,
  ): Promise<string | null> {
    const q = [
      `name = ${literal(name)}`,
      `mimeType = '${FOLDER}'`,
      'trashed = false',
      `${literal(parent ?? 'root')} in parents`,
    ].join(' and ');
    const found = await api<{ files: { id: string }[] }>(
      access,
      `${FILES}?${new URLSearchParams({ q, fields: 'files(id)', spaces: 'drive', pageSize: '1' })}`,
    );
    return found.files[0]?.id ?? null;
  }

  async function folderIn(access: string, name: string, parent: string | null): Promise<string> {
    const found = await findFolder(access, name, parent);
    if (found) return found;
    const made = await api<{ id: string }>(access, `${FILES}?fields=id`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name, mimeType: FOLDER, parents: [parent ?? 'root'] }),
    });
    return made.id;
  }

  return {
    authUrl(state: string): string {
      return `${AUTH}?${new URLSearchParams({
        client_id: options.clientId,
        redirect_uri: options.redirectUri,
        response_type: 'code',
        scope: SCOPES.join(' '),
        access_type: 'offline',
        prompt: 'consent',
        include_granted_scopes: 'true',
        state,
      })}`;
    },

    async exchange(code: string) {
      const body = await token({
        code,
        redirect_uri: options.redirectUri,
        grant_type: 'authorization_code',
      });
      if (!body.refresh_token) throw new DriveRefused(400, 'no_refresh_token');
      return {
        refreshToken: body.refresh_token,
        accessToken: body.access_token!,
        expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000,
        email: emailOf(body.id_token),
      };
    },

    async refresh(refreshToken: string) {
      const body = await token({ refresh_token: refreshToken, grant_type: 'refresh_token' });
      return {
        accessToken: body.access_token!,
        expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000,
      };
    },

    async revoke(refreshToken: string): Promise<void> {
      await http(`${REVOKE}?${new URLSearchParams({ token: refreshToken })}`, { method: 'POST' });
    },

    /** Finds or makes My Drive › a › b › …, and gives the last folder's id. */
    async folder(access: string, path: string[]): Promise<string> {
      let parent: string | null = null;
      for (const name of path) parent = await folderIn(access, name, parent);
      return parent ?? 'root';
    },

    async folderLink(access: string, name: string): Promise<string | null> {
      const id = await findFolder(access, name, null);
      return id && `https://drive.google.com/drive/folders/${id}`;
    },

    async upload(
      access: string,
      input: { parent: string; name: string; mime: string; bytes: Uint8Array },
    ): Promise<{ id: string; link: string }> {
      const boundary = `trame-${crypto.randomUUID()}`;
      const head = Buffer.from(
        `--${boundary}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n` +
          JSON.stringify({ name: input.name, parents: [input.parent] }) +
          `\r\n--${boundary}\r\ncontent-type: ${input.mime}\r\n\r\n`,
      );
      const tail = Buffer.from(`\r\n--${boundary}--`);
      const made = await api<{ id: string; webViewLink?: string }>(
        access,
        `${UPLOAD}?uploadType=multipart&fields=id,webViewLink`,
        {
          method: 'POST',
          headers: { 'content-type': `multipart/related; boundary=${boundary}` },
          body: Buffer.concat([head, Buffer.from(input.bytes), tail]),
        },
      );
      return { id: made.id, link: made.webViewLink ?? '' };
    },

    /** Writes again a file Trame made: its name, its folder and its content; false when it is gone. */
    async rewrite(
      access: string,
      id: string,
      input: { parent: string; name: string; mime: string; bytes: Uint8Array },
    ): Promise<boolean> {
      const at = `${encodeURIComponent(id)}`;
      const now = await http(`${FILES}/${at}?fields=parents,trashed`, {
        headers: { authorization: `Bearer ${access}` },
      });
      if (now.status === 404) return false;
      if (!now.ok) throw new DriveRefused(now.status, await now.text());
      const { parents = [], trashed } = (await now.json()) as {
        parents?: string[];
        trashed?: boolean;
      };
      if (trashed) return false;
      const moved = !parents.includes(input.parent);
      const boundary = `trame-${crypto.randomUUID()}`;
      const query = new URLSearchParams({
        uploadType: 'multipart',
        fields: 'id',
        ...(moved ? { addParents: input.parent, removeParents: parents.join(',') } : {}),
      });
      await api(access, `${UPLOAD}/${at}?${query}`, {
        method: 'PATCH',
        headers: { 'content-type': `multipart/related; boundary=${boundary}` },
        body: Buffer.concat([
          Buffer.from(
            `--${boundary}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n` +
              JSON.stringify({ name: input.name }) +
              `\r\n--${boundary}\r\ncontent-type: ${input.mime}\r\n\r\n`,
          ),
          Buffer.from(input.bytes),
          Buffer.from(`\r\n--${boundary}--`),
        ]),
      });
      return true;
    },

    /** Puts a file Trame made in the bin of the Drive; one already gone is fine. */
    async bin(access: string, id: string): Promise<void> {
      const response = await http(`${FILES}/${encodeURIComponent(id)}?fields=id`, {
        method: 'PATCH',
        headers: { authorization: `Bearer ${access}`, 'content-type': 'application/json' },
        body: JSON.stringify({ trashed: true }),
      });
      if (!response.ok && response.status !== 404)
        throw new DriveRefused(response.status, await response.text());
    },

    /** The bytes, or null when the file left the Drive (deleted, trashed or out of reach). */
    async download(access: string, id: string): Promise<Uint8Array | null> {
      const meta = await http(`${FILES}/${encodeURIComponent(id)}?fields=trashed`, {
        headers: { authorization: `Bearer ${access}` },
      });
      if (meta.status === 404 || meta.status === 403) return null;
      if (!meta.ok) throw new DriveRefused(meta.status, await meta.text());
      if (((await meta.json()) as { trashed?: boolean }).trashed) return null;
      const response = await http(`${FILES}/${encodeURIComponent(id)}?alt=media`, {
        headers: { authorization: `Bearer ${access}` },
      });
      if (response.status === 404) return null;
      if (!response.ok) throw new DriveRefused(response.status, await response.text());
      return new Uint8Array(await response.arrayBuffer());
    },
  };
}

export type GoogleDrive = ReturnType<typeof googleDrive>;
