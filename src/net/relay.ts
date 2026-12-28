const refreshMs = 270_000
const maxBuffered = 32_000
/** Two players only meet if the website puts them on the same server. After this long without a word, try again. */
const apartMs = 3500

export function connectRelay(
  token: string,
  receive: (from: string, packet: unknown) => void,
) {
  let active: WebSocket | undefined
  let pending: WebSocket | undefined
  let retry: number
  let renewal: number
  let stopped = false
  let heard = 0

  function connect() {
    if (stopped || pending) return
    const url = new URL('/api/relay', window.location.href)
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
    const socket = new WebSocket(url)
    pending = socket
    const timeout = window.setTimeout(() => socket.close(), 9000)
    socket.onopen = () => socket.send(JSON.stringify({ token }))
    socket.onmessage = ({ data }) => {
      if (stopped || typeof data !== 'string' || data.length > 12_000) return
      let message
      try {
        message = JSON.parse(data)
      } catch {
        return
      }
      if (message?.ready === true && pending === socket) {
        window.clearTimeout(timeout)
        const previous = active
        active = socket
        heard = Date.now()
        pending = undefined
        window.clearTimeout(renewal)
        renewal = window.setTimeout(connect, refreshMs)
        previous?.close()
      }
      if (active === socket && typeof message?.from === 'string') {
        heard = Date.now()
        receive(message.from, message.packet)
      }
    }
    socket.onclose = () => {
      window.clearTimeout(timeout)
      if (pending === socket) pending = undefined
      else if (active === socket) active = undefined
      else return
      if (!stopped && !pending) {
        window.clearTimeout(retry)
        retry = window.setTimeout(connect, 850)
      }
    }
  }

  connect()
  const watch = window.setInterval(() => {
    if (active && Date.now() - heard > apartMs) connect()
  }, 500)
  return {
    send(data: string) {
      if (
        active?.readyState === WebSocket.OPEN &&
        active.bufferedAmount < maxBuffered
      ) {
        active.send(data)
      }
    },
    close() {
      stopped = true
      window.clearInterval(watch)
      window.clearTimeout(retry)
      window.clearTimeout(renewal)
      active?.close()
      pending?.close()
    },
  }
}
