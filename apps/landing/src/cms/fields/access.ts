import type { Access } from "payload"

/** Public visitors can only read published documents; authenticated CMS users can read drafts too. */
export const publishedOnlyOrAdmin: Access = ({ req: { user } }) => {
  if (user) return true
  return {
    _status: {
      equals: "published",
    },
  }
}

export const authenticatedOnly: Access = ({ req: { user } }) => Boolean(user)

export const adminOnly: Access = ({ req: { user } }) => user?.role === "admin"
