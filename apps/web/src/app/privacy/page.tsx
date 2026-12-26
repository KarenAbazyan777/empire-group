import type { Metadata } from "next";
import { Privacy } from "@/components/privacy";

export const metadata: Metadata = { title: "Privacy · Empire Group" };

export default function PrivacyPage() {
  return <Privacy />;
}
