-- Trame's own services (spec 093): one line for each account, like any tool.
create unique index tools_house on tools (account_id) where address = 'trame:services';
