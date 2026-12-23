import { createApp } from 'vue'
import { createPipewavePlugin, PipewaveModuleConfig } from '@pipewave/vue'
import './index.css'
import EchoApp from './components/EchoApp.vue'

const config = new PipewaveModuleConfig({
  backendEndpoint: 'localhost:8080/pipewave', // no http:// or ws://
  insecure: true, // use http and ws, for local development only
  // Return your real access token here. This backend takes it as the user name.
  getAccessToken: async () => 'default',
})

createApp(EchoApp).use(createPipewavePlugin(config)).mount('#app')
