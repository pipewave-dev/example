import { createApp } from 'vue'
import { createPipewavePlugin, PipewaveModuleConfig } from '@pipewave/vue'
import './index.css'
import App from './App.vue'

const config = new PipewaveModuleConfig({
  backendEndpoint: 'localhost:8080/pipewave',
  insecure: true,
  getAccessToken: async () => {
    return 'default'
  },
})

createApp(App).use(createPipewavePlugin(config)).mount('#app')
