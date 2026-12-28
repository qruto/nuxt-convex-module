import { ASSISTANT_MAX_BYTES, ASSISTANT_PATH } from '../../shared/assistant'

// nuxt-security's size limit reads the Content-Length header, which a chunked
// request does not send. This counts the bytes that arrive and answers 413 at
// the same limit. The body is handed on, since a stream can be read only once.
export default defineEventHandler(async (event) => {
  // An internal `$fetch` carries its body on the event and has no stream.
  if (event.method !== 'POST' || !event.path.startsWith(ASSISTANT_PATH) || event._requestBody) return

  const { req } = event.node
  const chunks: Buffer[] = []
  let size = 0
  await new Promise<void>((resolve, reject) => {
    function collect(chunk: Buffer) {
      size += chunk.length
      chunks.push(chunk)
      if (size < ASSISTANT_MAX_BYTES) return
      // Drop the rest unread, so the client still gets the answer.
      req.off('data', collect).resume()
      reject(createError({ statusCode: 413, statusMessage: 'Payload Too Large' }))
    }
    req.on('data', collect).on('end', resolve).on('error', reject)
  })
  event._requestBody = Buffer.concat(chunks)
})
