import type { Json } from "./database.types";
import { supabase } from "./supabase";

export type GameSave = {
  id: string;
  user_id: string;
  name: string;
  schema_version: number;
  payload: Json;
  created_at: string;
  updated_at: string;
};

export async function listGameSaves(userId: string): Promise<GameSave[]> {
  if (!supabase) throw new Error("Supabase не настроен.");

  const { data, error } = await supabase
    .from("game_saves")
    .select("*")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });

  if (error) throw error;
  return data;
}

export async function createGameSave(
  userId: string,
  name: string,
  payload: Json,
): Promise<GameSave> {
  if (!supabase) throw new Error("Supabase не настроен.");

  const normalizedName = name.trim();
  if (!normalizedName) throw new Error("Название сохранения не может быть пустым.");

  const { data, error } = await supabase
    .from("game_saves")
    .insert({
      user_id: userId,
      name: normalizedName,
      schema_version: 1,
      payload,
    })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function deleteGameSave(userId: string, saveId: string): Promise<void> {
  if (!supabase) throw new Error("Supabase не настроен.");

  const { error } = await supabase
    .from("game_saves")
    .delete()
    .eq("id", saveId)
    .eq("user_id", userId);

  if (error) throw error;
}
