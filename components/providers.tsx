"use client";

import { SWRConfig } from "swr";
import { useState } from "react";
import { Toaster } from "sonner";
import { ProfileProvider } from "@/hooks/use-profile";

const swrConfig = {
  revalidateOnFocus: false,
  shouldRetryOnError: false,
};

export function Providers({ children }: { children: React.ReactNode }) {
  const [swrKey] = useState(() => Date.now());

  return (
    <SWRConfig value={swrConfig}>
      <ProfileProvider>{children}</ProfileProvider>
      <Toaster position="top-center" richColors closeButton />
    </SWRConfig>
  );
}