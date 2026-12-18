import type { ReactNode } from "react";

export default function SectionHeading({ children }: { children: ReactNode }) {
  return <h1 className="text-4xl md:pb-12 md:text-6xl">{children}</h1>;
}
