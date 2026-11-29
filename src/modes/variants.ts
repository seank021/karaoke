"use client";

import { useSearchParams } from "next/navigation";

export function parseVariants(raw: string | null): string[] {
  return raw?.split(",").map((variant) => variant.trim()).filter(Boolean) ?? [];
}

export function useVariants(): string[] {
  const searchParams = useSearchParams();
  return parseVariants(searchParams.get("v"));
}
