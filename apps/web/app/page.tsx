import type { Metadata } from "next";
import { LANDING_TEXT } from "@/features/landing/content";
import { LandingPage } from "@/features/landing/LandingPage";

export const metadata: Metadata = {
  title: { absolute: LANDING_TEXT.en.meta.title },
  description: LANDING_TEXT.en.meta.description,
  alternates: { languages: { en: "/", id: "/id" } },
};

export default function Home() {
  return <LandingPage lang="en" />;
}
