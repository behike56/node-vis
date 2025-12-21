import { open, save } from "@tauri-apps/plugin-dialog";
import { readTextFile, writeTextFile } from "@tauri-apps/plugin-fs";
import { documentDir, join } from "@tauri-apps/api/path";


export async function loadTextFromFile(): Promise<{ path: string; text: string } | null> {
  const selected = await open({
    multiple: false,
    filters: [{ name: "SysViz", extensions: ["sysviz", "txt"] }]
  });
  if (!selected || Array.isArray(selected)) return null;

  const text = await readTextFile(selected);
  return { path: selected, text };
}

export async function saveAsText(text: string, suggestedPath?: string): Promise<string | null> {
  const base = await documentDir();
  const defaultPath = suggestedPath ?? (await join(base, "SysViz", "diagram.sysviz"));

  const path = await save({
    defaultPath,
    filters: [{ name: "SysViz", extensions: ["sysviz"] }]
  });
  if (!path) return null;

  await writeTextFile(path, text);
  return path;
}

export async function saveText(path: string, text: string): Promise<void> {
  await writeTextFile(path, text);
}

export async function exportJson(jsonText: string, suggested?: string) {
  const path = await save({
    defaultPath: suggested ?? "ir.json",
    filters: [{ name: "JSON", extensions: ["json"] }]
  });
  if (!path) return null;

  await writeTextFile(path, jsonText);
  return path;
}