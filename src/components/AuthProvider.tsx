"use client";

import { SessionProvider } from "next-auth/react";
import { MotionConfig } from "framer-motion";
import { Toaster } from "react-hot-toast";

export default function AuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SessionProvider
      refetchInterval={15 * 60}
      refetchOnWindowFocus={true}
      refetchWhenOffline={false}
    >
      <MotionConfig reducedMotion="user">
        {children}
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 4000,
          }}
        />
      </MotionConfig>
    </SessionProvider>
  );
}
