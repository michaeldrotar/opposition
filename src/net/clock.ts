/** Calls `beat` every `ms`, also while the page is hidden, where a page's own timers nearly stop. */
export function clock(beat: () => void, ms: number) {
  const url = URL.createObjectURL(new Blob(['let timer; onmessage = ({ data }) => { clearInterval(timer); timer = setInterval(() => postMessage(0), data) }'], { type: 'text/javascript' }))
  const worker = new Worker(url)
  worker.onmessage = beat
  const every = (ms: number) => worker.postMessage(ms)
  every(ms)
  return {
    every,
    stop: () => {
      worker.terminate()
      URL.revokeObjectURL(url)
    },
  }
}
