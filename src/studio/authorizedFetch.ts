import { supabase } from "@/integrations/supabase/client";

export async function authorizedFetch(path: string, init: RequestInit) {
  const { data } = await supabase.auth.getSession();
  const headers = new Headers(init.headers);
  if (data.session) headers.set("Authorization", "Bearer " + data.session.access_token);
  return fetch(path, { ...init, headers });
}
