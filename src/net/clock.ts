/** Calls `beat` about sixty times a second, also while the page is hidden, where a page's own timers nearly stop. Returns how to end it. */
export function clock(beat: () => void) {
  const url = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 16)'], { type: 'text/javascript' }))
  const worker = new Worker(url)
  worker.onmessage = beat
  return () => {
    worker.terminate()
    URL.revokeObjectURL(url)
  }
}
