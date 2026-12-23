<script setup lang="ts">
import { ref } from 'vue'
import { usePipewaveConnectionInfo, usePipewaveMessage } from '@pipewave/vue'
import InputArea from './InputArea.vue'

const decoder = new TextDecoder()
const messages = ref<string[]>([])

const { status, isConnected, isSuspended, resetRetryCount } = usePipewaveConnectionInfo()

usePipewaveMessage('ECHO_RES', async (data) => {
  messages.value.push(decoder.decode(data))
})
</script>

<template>
  <div>
    <InputArea :is-connected="isConnected" />
    <p>
      Status:
      <span :style="{ color: isConnected ? 'green' : 'red' }">{{ status }}</span>
    </p>
    <!-- SUSPEND means the SDK gave up reconnecting and waits for the user. -->
    <button v-if="isSuspended" @click="resetRetryCount">Retry</button>
    <p v-for="(msg, i) in messages" :key="i">{{ msg }}</p>
  </div>
</template>
