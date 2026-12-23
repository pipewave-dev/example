<script setup lang="ts">
import { computed, ref } from 'vue'
import { usePipewaveSend } from '@pipewave/vue'

const props = defineProps<{ isConnected: boolean }>()

const encoder = new TextEncoder()
const input = ref('')
const { send } = usePipewaveSend()
const canSend = computed(() => props.isConnected && input.value.trim() !== '')

const handleSend = () => {
  if (!canSend.value) return
  send({
    id: crypto.randomUUID(),
    msgType: 'ECHO_REQ',
    data: encoder.encode(input.value),
  }).catch(console.error) // rejects when the connection is not open
  input.value = ''
}
</script>

<template>
  <div>
    <input v-model="input" placeholder="Type a message..." @keydown.enter="handleSend" />
    <button :disabled="!canSend" @click="handleSend">Send</button>
  </div>
</template>
