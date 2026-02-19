import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import path from "path"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function getVaultPath(): string {
  const envPath = process.env.VAULT_PATH
  if (envPath && path.isAbsolute(envPath)) {
    return envPath
  }
  // Resolve relative to the project root (one level up from dashboard/)
  const projectRoot = path.resolve(process.cwd(), "..")
  return path.resolve(projectRoot, envPath || "AI_Employee_Vault")
}

export function getProjectRoot(): string {
  return path.resolve(process.cwd(), "..")
}

export function sanitizeId(filename: string): string {
  return Buffer.from(filename).toString("base64url")
}

export function filenameFromId(id: string): string {
  return Buffer.from(id, "base64url").toString("utf-8")
}
