-- =========================================================
-- Arreglar el registro de usuarias nuevas.
--
-- handle_new_user (el trigger que crea la fila de "profesores" al
-- registrarse) seguía en la versión de la 007, que además sembraba las
-- reglas por defecto en reglas_dificultad. La 010 borró esa tabla pero no
-- actualizó la función, así que desde entonces todo registro fallaba con
-- "Database error saving new user" y no se creaba la cuenta.
--
-- Se redefine para que solo cree el profesor. Sigue siendo security
-- definer (lo dispara Supabase Auth, que no tiene permiso para escribir en
-- public.profesores), pero ahora con search_path vacío y nombres
-- cualificados, como recomienda Supabase para estas funciones.
--
-- No borra ni modifica ningún dato: las cuentas que fallaron no llegaron a
-- crearse, así que no hay nada que reparar.
-- =========================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profesores (id, nombre, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'nombre', ''), new.email);

  return new;
end;
$$;

-- Solo la usa el trigger: nadie tiene que poder llamarla directamente.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
