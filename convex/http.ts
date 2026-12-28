import { httpRouter } from 'convex/server'
import { Webhook } from 'standardwebhooks'
import { internal } from './_generated/api'
import { httpAction } from './_generated/server'

declare const process: { env: Record<string, string | undefined> }

const http = httpRouter()
/** Clerk says here that an account was deleted, wherever its player did that. */
http.route({
  path: '/clerk-events',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    const secret = process.env.CLERK_WEBHOOK_SIGNING_SECRET
    if (!secret) return new Response('Webhook not configured', { status: 503 })
    let event
    try {
      event = new Webhook(secret).verify(await request.text(), {
        'webhook-id': request.headers.get('svix-id') ?? '',
        'webhook-timestamp': request.headers.get('svix-timestamp') ?? '',
        'webhook-signature': request.headers.get('svix-signature') ?? '',
      }) as { type: string; data: { id: string } }
    } catch {
      return new Response('Invalid signature', { status: 400 })
    }
    if (event.type === 'user.deleted') await ctx.runMutation(internal.accounts.erase, { user: event.data.id })
    return new Response(null, { status: 204 })
  }),
})
export default http
