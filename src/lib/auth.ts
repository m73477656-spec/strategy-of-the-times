import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "./supabase";

export type AuthState = {
  session: Session | null;
  user: User | null;
};

export async function getInitialAuthState(): Promise<AuthState> {
  if (!supabase) return { session: null, user: null };

  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;

  return {
    session: data.session,
    user: data.session?.user ?? null,
  };
}

export function subscribeToAuthChanges(
  onChange: (state: AuthState) => void,
): () => void {
  if (!supabase) return () => undefined;

  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    onChange({
      session,
      user: session?.user ?? null,
    });
  });

  return () => data.subscription.unsubscribe();
}

export async function signIn(email: string, password: string): Promise<void> {
  if (!supabase) throw new Error("Supabase не настроен. Заполни .env.local.");
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function signUp(email: string, password: string): Promise<boolean> {
  if (!supabase) throw new Error("Supabase не настроен. Заполни .env.local.");

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: window.location.origin,
    },
  });

  if (error) throw error;
  return data.user !== null && data.session === null;
}

export async function signOut(): Promise<void> {
  if (!supabase) throw new Error("Supabase не настроен.");
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}
