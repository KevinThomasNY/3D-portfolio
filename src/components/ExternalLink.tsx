import type { AnchorHTMLAttributes } from "react";

type ExternalLinkProps = Omit<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  "target" | "rel"
>;

// A link that opens in a new tab without giving the new page access to this one.
export default function ExternalLink({ href, ...props }: ExternalLinkProps) {
  return <a href={href} target="_blank" rel="noopener noreferrer" {...props} />;
}
