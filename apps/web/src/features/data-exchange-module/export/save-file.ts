/** Saves text or base64 content as a download in the browser. */
export function saveFile(
  fileName: string,
  contentType: string,
  content: string,
  encoding: "utf8" | "base64"
) {
  const bytes =
    encoding === "base64"
      ? Uint8Array.from(atob(content), (c) => c.charCodeAt(0))
      : new TextEncoder().encode(content)
  const url = URL.createObjectURL(new Blob([bytes], { type: contentType }))
  const a = document.createElement("a")
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
}
