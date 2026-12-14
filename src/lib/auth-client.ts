import { createAuthClient } from 'better-auth/react'
import { inferAdditionalFields, multiSessionClient, twoFactorClient, usernameClient } from 'better-auth/client/plugins'
import { passkeyClient } from '@better-auth/passkey/client'
import type { auth } from './auth'

export const authClient = createAuthClient({
  plugins: [
    multiSessionClient(),
    twoFactorClient(),
    passkeyClient(),
    usernameClient(),
    inferAdditionalFields<typeof auth>(),
  ],
})

export const { signIn, signUp, signOut, useSession } = authClient
