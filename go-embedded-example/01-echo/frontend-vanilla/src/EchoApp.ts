import { WsStatus } from '@pipewave/core'
import { pipewave } from './pipewave'

const Encoder = new TextEncoder()
const Decoder = new TextDecoder()

export function mountEchoApp(root: HTMLElement) {
  root.innerHTML = `
    <div>
      <div>
        <input id="input" placeholder="Type a message..." />
        <button id="send" disabled>Send</button>
      </div>

      <p>Status: <span id="status"></span></p>
      <button id="retry" hidden>Retry</button>
      <div id="messages"></div>
    </div>
  `

  const input = root.querySelector<HTMLInputElement>('#input')!
  const sendBtn = root.querySelector<HTMLButtonElement>('#send')!
  const retryBtn = root.querySelector<HTMLButtonElement>('#retry')!
  const statusEl = root.querySelector<HTMLSpanElement>('#status')!
  const messagesEl = root.querySelector<HTMLDivElement>('#messages')!

  const renderStatus = () => {
    const status = pipewave.getStatus()
    const isConnected = status === WsStatus.READY

    statusEl.textContent = status
    statusEl.style.color = isConnected ? 'green' : 'red'
    sendBtn.disabled = !isConnected || !input.value.trim()
    retryBtn.hidden = status !== WsStatus.SUSPEND
  }

  const handleSend = (text: string) => {
    if (!text.trim()) return

    pipewave.send({
      id: crypto.randomUUID(),
      msgType: 'ECHO_REQ',
      data: Encoder.encode(text),
    })
    input.value = ''
    renderStatus()
  }

  input.addEventListener('input', renderStatus)
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleSend(input.value)
  })
  sendBtn.addEventListener('click', () => handleSend(input.value))
  retryBtn.addEventListener('click', () => pipewave.resetRetryCount())

  // The vanilla client exposes plain callbacks instead of reactive state, so
  // re-render whenever the connection status changes.
  pipewave.onStatusChange(async () => renderStatus())

  pipewave.onMessage('ECHO_RES', async (data: Uint8Array) => {
    const p = document.createElement('p')
    p.textContent = Decoder.decode(data)
    messagesEl.appendChild(p)
  })

  pipewave.connect()
  renderStatus()
}
