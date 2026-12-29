-- What a service said when it refused (spec 084), in its own words, beside Trame's reason.
alter table tools add column words text check (length(words) <= 400);
