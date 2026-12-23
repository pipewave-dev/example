import { createPipewave } from '@pipewave/vanilla'

/** One client shared by the whole app. Nothing connects until `connect()` is called. */
export const pipewave = createPipewave({
  backendEndpoint: 'localhost:8080/pipewave', // no http:// or ws://
  insecure: true, // use http and ws, for local development only
  // Return your real access token here. This backend takes it as the user name.
  getAccessToken: async () => 'default',
})
