import { WsStatus } from '@pipewave/core' // not re-exported by @pipewave/vanilla
import { pipewave } from './pipewave'

const encoder = new TextEncoder()
const decoder = new TextDecoder()

export function mountEchoApp(root: HTMLElement) {
  root.innerHTML = `
    <div>
      <input id="input" placeholder="Type a message..." />
      <button id="send" disabled>Send</button>
    </div>
    <p>Status: <span id="status"></span></p>
    <button id="retry" hidden>Retry</button>
    <div id="messages"></div>
  `
  const input = root.querySelector<HTMLInputElement>('#input')!
  const sendBtn = root.querySelector<HTMLButtonElement>('#send')!
  const retryBtn = root.querySelector<HTMLButtonElement>('#retry')!
  const statusEl = root.querySelector<HTMLSpanElement>('#status')!
  const messagesEl = root.querySelector<HTMLDivElement>('#messages')!

  const canSend = () => pipewave.getStatus() === WsStatus.READY && input.value.trim() !== ''

  const render = () => {
    const status = pipewave.getStatus()
    statusEl.textContent = status
    statusEl.style.color = status === WsStatus.READY ? 'green' : 'red'
    sendBtn.disabled = !canSend()
    // SUSPEND means the SDK gave up reconnecting and waits for the user.
    retryBtn.hidden = status !== WsStatus.SUSPEND
  }

  const handleSend = () => {
    if (!canSend()) return
    pipewave
      .send({
        id: crypto.randomUUID(),
        msgType: 'ECHO_REQ',
        data: encoder.encode(input.value),
      })
      .catch(console.error) // rejects when the connection is not open
    input.value = ''
    render()
  }

  input.addEventListener('input', render)
  input.addEventListener('keydown', (e) => e.key === 'Enter' && handleSend())
  sendBtn.addEventListener('click', handleSend)
  retryBtn.addEventListener('click', () => pipewave.resetRetryCount())

  // Callbacks replace reactive state: render again whenever the status changes.
  pipewave.onStatusChange(async () => render())

  pipewave.onMessage('ECHO_RES', async (data) => {
    const p = document.createElement('p')
    p.textContent = decoder.decode(data)
    messagesEl.append(p)
  })

  pipewave.connect()
  render()
}
