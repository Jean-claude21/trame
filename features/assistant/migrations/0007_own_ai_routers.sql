-- Routers and other services (spec 091): what the chosen model was when it was chosen (its name, its
-- prices, the address of the service), so it goes on answering when the list of the router does not.
-- Null: chosen before this; the maker's own list says it. The limit is in the money of the maker.
alter table own_ai add column about jsonb;
