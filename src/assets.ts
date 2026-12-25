// Literal paths also let the standalone builder replace images with embedded data URLs.
export function asset(path: string) {
  if (path.startsWith('data:')) return path
  return (import.meta.env?.BASE_URL || '/') + path.replace(/^\//, '')
}
