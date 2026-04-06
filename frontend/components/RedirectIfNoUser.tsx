"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { loadUser } from "@/lib/session";

export function RedirectIfNoUser() {
  const router = useRouter();
  useEffect(() => {
    if (!loadUser()) router.replace("/");
  }, [router]);
  return null;
}
