import { NextAuthOptions, User } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { getAllowedUserByEmail } from "@/lib/auth/allowlist";

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" }
      },
      async authorize(credentials): Promise<User | null> {
        const email = credentials?.email?.trim().toLowerCase();
        if (!email) return null;

        // Пароль не проверяем — авторизация по allowlist (беспарольный вход)
        const allowedUser = getAllowedUserByEmail(email);
        if (!allowedUser) return null;

        return {
          id: email,
          email: email,
          name: allowedUser.name ?? email.split('@')[0],
          role: allowedUser.role,
          banks: allowedUser.banks,
        } as User;
      }
    })
  ],
  session: { strategy: "jwt" },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.role = (user as any).role;
        token.banks = (user as any).banks;
        token.email = user.email;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).role = token.role;
        (session.user as any).banks = token.banks;
        (session.user as any).email = token.email as string;
      }
      return session;
    }
  },
  pages: {
    signIn: "/auth/signin",
  },
  secret: process.env.NEXTAUTH_SECRET,
};