import { useState } from 'react';
import { Icon } from '@trame/design';
import { SheetHead } from '@/shared/ui/SheetHead.tsx';
import type { Tool } from '@/shared/data/tools.ts';
import { useAddTool, useSheet } from './ToolRows.tsx';
import * as m from '@/paraglide/messages.js';

export const backHere = () => `${location.pathname}?tab=services`;

/** « Ajouter un nouveau service » (spec 082): any one, by its address; the known ones are in the list. */
export function AddToolSheet() {
  const { add, busy } = useAddTool(backHere);
  const open = useSheet();
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [kind, setKind] = useState<'mcp' | 'api'>('mcp');
  const [auth, setAuth] = useState<Tool['auth']>('oauth');
  const [key, setKey] = useState('');
  const [header, setHeader] = useState('');
  return (
    <aside className="sheet on" aria-label={m.services_add_title()}>
      <SheetHead title={m.services_add_title()} />
      <div className="sh-b">
        <p className="muted">{m.services_add_lead()}</p>
        <button className="btn sm" type="button" onClick={() => open('mail-boxes')}>
          <Icon name="i-mail" />
          {m.mail_add()}
        </button>
        <form
          className="form"
          style={{ marginTop: 14 }}
          onSubmit={(e) => {
            e.preventDefault();
            void add({
              name,
              address,
              kind,
              auth: kind === 'api' && auth === 'oauth' ? 'none' : auth,
              ...(auth === 'key' ? { key, ...(header ? { header } : {}) } : {}),
            });
          }}
        >
          <label className="field">
            <span>{m.tool_name()}</span>
            <input
              className="finp"
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="field">
            <span>{m.tool_address()}</span>
            <input
              className="finp"
              type="url"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
            <small className="muted">{m.tool_address_hint()}</small>
          </label>
          <label className="field">
            <span>{m.tool_kind()}</span>
            <select
              className="finp"
              value={kind}
              onChange={(e) => setKind(e.target.value as 'mcp' | 'api')}
            >
              <option value="mcp">{m.tool_kind_mcp()}</option>
              <option value="api">{m.tool_kind_api()}</option>
            </select>
          </label>
          <label className="field">
            <span>{m.tool_auth()}</span>
            <select
              className="finp"
              value={kind === 'api' && auth === 'oauth' ? 'none' : auth}
              onChange={(e) => setAuth(e.target.value as Tool['auth'])}
            >
              {kind === 'mcp' ? <option value="oauth">{m.tool_auth_oauth()}</option> : null}
              <option value="key">{m.tool_auth_key()}</option>
              <option value="none">{m.tool_auth_none()}</option>
            </select>
          </label>
          {auth === 'key' ? (
            <>
              <label className="field">
                <span>{m.tool_key()}</span>
                <input
                  className="finp"
                  type="password"
                  autoComplete="off"
                  required
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                />
                <small className="muted">{m.tool_key_sealed()}</small>
              </label>
              <label className="field">
                <span>{m.tool_header()}</span>
                <input
                  className="finp"
                  value={header}
                  pattern="[A-Za-z0-9\-]+"
                  onChange={(e) => setHeader(e.target.value)}
                />
                <small className="muted">{m.tool_header_hint()}</small>
              </label>
            </>
          ) : null}
          <button className="btn pri" type="submit" disabled={busy}>
            {m.service_connect()}
          </button>
        </form>
      </div>
    </aside>
  );
}
