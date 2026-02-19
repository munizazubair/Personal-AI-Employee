import matter from "gray-matter"
import fs from "fs/promises"

export interface ParsedFile<T> {
  frontmatter: T;
  body: string;
}

export async function parseMarkdownFile<T>(filePath: string): Promise<ParsedFile<T>> {
  const raw = await fs.readFile(filePath, "utf-8")
  const { data, content } = matter(raw)
  return {
    frontmatter: data as T,
    body: content.trim(),
  }
}

export async function writeFrontmatter<T extends Record<string, unknown>>(
  filePath: string,
  frontmatter: T,
  body: string
): Promise<void> {
  const content = matter.stringify(body, frontmatter)
  await fs.writeFile(filePath, content, "utf-8")
}

export async function updateFrontmatter<T extends Record<string, unknown>>(
  filePath: string,
  updates: Partial<T>
): Promise<void> {
  const raw = await fs.readFile(filePath, "utf-8")
  const { data, content } = matter(raw)
  const updated = { ...data, ...updates, updated: new Date().toISOString() }
  const output = matter.stringify(content, updated)
  await fs.writeFile(filePath, output, "utf-8")
}
