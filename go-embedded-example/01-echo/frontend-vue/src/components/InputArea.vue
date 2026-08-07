<script setup lang="ts">
import { ref } from 'vue'
import { usePipewaveSend } from '@pipewave/vue'

defineProps<{ isConnected: boolean }>()

const Encoder = new TextEncoder()

const input = ref('')
const { send } = usePipewaveSend()

const handleSend = (text: string) => {
  if (!text.trim()) return

  send({
    id: crypto.randomUUID(),
    msgType: 'ECHO_REQ',
    data: Encoder.encode(text),
  })
  input.value = ''
}
</script>

<template>
  <div>
    <input
      v-model="input"
      placeholder="Type a message..."
      @keydown.enter="handleSend(input)"
    />
    <button :disabled="!isConnected || !input.trim()" @click="handleSend(input)">
      Send
    </button>
  </div>
</template>
