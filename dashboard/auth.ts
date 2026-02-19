import NextAuth from "next-auth"
import Google from "next-auth/providers/google"
import GitHub from "next-auth/providers/github"

const allowedEmails = (process.env.ALLOWED_EMAILS ?? "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean)

export const { auth, handlers, signIn, signOut } = NextAuth({
  providers: [Google, GitHub],
  pages: {
    signIn: "/auth/signin",
  },
  callbacks: {
    signIn({ user }) {
      if (allowedEmails.length === 0) return true
      return allowedEmails.includes(user.email?.toLowerCase() ?? "")
    },
    authorized({ auth }) {
      return !!auth?.user
    },
  },
})
