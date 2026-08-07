<script setup lang="ts">
import { ref } from 'vue'
import { usePipewaveConnectionInfo, usePipewaveMessage } from '@pipewave/vue'
import InputArea from './InputArea.vue'

const Decoder = new TextDecoder()

const messages = ref<string[]>([])

const { status, isConnected, isSuspended, resetRetryCount } = usePipewaveConnectionInfo()

usePipewaveMessage('ECHO_RES', async (data: Uint8Array) => {
  messages.value = [...messages.value, Decoder.decode(data)]
})
</script>

<template>
  <div>
    <InputArea :is-connected="isConnected" />

    <p>
      Status:
      <span :style="{ color: isConnected ? 'green' : 'red' }">{{ status }}</span>
    </p>
    <button v-if="isSuspended" @click="resetRetryCount">Retry</button>
    <p v-for="(msg, i) in messages" :key="i">{{ msg }}</p>
  </div>
</template>
