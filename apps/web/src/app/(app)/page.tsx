"use client";

import { useMe } from "@/features/auth/hooks/useMe";
import { BookPanel } from "@/features/book/components/bookPanel";

export default function HomePage() {
  const { data: me } = useMe();
  return me ? <BookPanel me={me} /> : null;
}
