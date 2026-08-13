// src/lib/auth.ts
import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
// ... остальные импорты из твоего route.ts

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" }
      },
      async authorize(credentials) {
        // ... твоя логика из route.ts
      }
    })
  ],
  session: { strategy: "jwt" },
  // ... остальные настройки (callbacks, pages и т.д.)
};