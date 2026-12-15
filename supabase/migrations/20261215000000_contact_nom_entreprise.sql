-- Formulaire de contact : un seul champ « Nom / entreprise » au lieu de Nom + Prénom.
-- Les messages déjà reçus gardent l'info : prénom et nom sont fusionnés dans `name`.
alter table public.contact_messages add column name text;

update public.contact_messages
  set name = left(trim(first_name || ' ' || last_name), 160);

alter table public.contact_messages
  alter column name set not null,
  add constraint contact_messages_name_check check (char_length(name) between 1 and 160),
  drop column first_name,
  drop column last_name;
