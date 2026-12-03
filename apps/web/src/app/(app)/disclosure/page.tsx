"use client";

import { useMe } from "@/features/auth/hooks/useMe";
import { DisclosureScreen } from "@/features/disclosure/components/disclosureScreen";

export default function DisclosurePage() {
  const { data: me } = useMe();
  return <DisclosureScreen plannerName={me?.name ?? ""} />;
}
