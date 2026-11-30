export function download(contents: string | Blob, type: string, filename: string): void {
  const url = URL.createObjectURL(typeof contents === 'string' ? new Blob([contents], { type }) : contents)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
