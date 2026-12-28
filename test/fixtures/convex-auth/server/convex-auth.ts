import { makeFunctionReference } from 'convex/server'

export default setupConvexAuthNuxt({
  refreshSession: makeFunctionReference<'mutation'>('auth:refreshSession'),
  signOut: makeFunctionReference<'mutation'>('auth:signOut'),
  isAuthenticated: makeFunctionReference<'query'>('auth:isAuthenticated'),
  signIn: [makeFunctionReference<'mutation'>('auth:completeSignInWithGithub')],
})
