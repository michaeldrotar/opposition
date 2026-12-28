declare const process: { env: Record<string, string> }

/** The database trusts whoever has signed in to a Stay Put Games account. Clerk handles that. */
export default { providers: [{ domain: process.env.CLERK_JWT_ISSUER_DOMAIN, applicationID: 'convex' }] }
