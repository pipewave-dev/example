import { createPipewave, PipewaveModuleConfig } from '@pipewave/vanilla'

const config = new PipewaveModuleConfig({
  backendEndpoint: 'localhost:8080/pipewave',
  insecure: true,
  getAccessToken: async () => {
    return 'default'
  },
})

/**
 * A single client instance shared by the whole app.
 * Unlike the React/Vue adapters, the vanilla SDK has no provider — you create
 * the client once and import it wherever you need it.
 */
export const pipewave = createPipewave(config)
