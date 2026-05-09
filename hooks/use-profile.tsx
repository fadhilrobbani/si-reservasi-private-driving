"use client";

import { createClient } from "@/lib/supabase/client";
import { useEffect, useState } from "react";

interface Profile {
  id: string;
  full_name: string | null;
  phone: string | null;
  role: "student" | "admin";
}

interface ProfileContext {
  profile: Profile | null;
  loading: boolean;
  refresh: () => Promise<void>;
}

import { createContext, useContext } from "react";

const ProfileContext = createContext<ProfileContext>({
  profile: null,
  loading: true,
  refresh: async () => {},
});

export function useProfile() {
  return useContext(ProfileContext);
}

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setProfile(null);
      setLoading(false);
      return;
    }

    const { data } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .single();

    setProfile(data);
    setLoading(false);
  };

  useEffect(() => {
    refresh();
  }, []);

  return (
    <ProfileContext.Provider value={{ profile, loading, refresh }}>
      {children}
    </ProfileContext.Provider>
  );
}