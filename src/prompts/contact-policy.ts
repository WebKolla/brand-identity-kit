import type { BrandKit } from "../brand/schema.js";

export interface ContactDetails {
  website?: string;
  email?: string;
  phone?: string;
  socials: Array<{ channel: string; handle: string }>;
}

export function contactDetails(kit: Pick<BrandKit, "brand" | "social">): ContactDetails {
  return {
    website: kit.brand.website?.trim() || undefined,
    email: kit.brand.email?.trim() || undefined,
    phone: kit.brand.phone?.trim() || undefined,
    socials: Object.entries(kit.social ?? {})
      .filter(([, v]) => typeof v === "string" && v.trim().length > 0)
      .map(([channel, handle]) => ({ channel, handle: handle.trim() })),
  };
}

export function hasContactDetails(kit: Pick<BrandKit, "brand" | "social">): boolean {
  const c = contactDetails(kit);
  return Boolean(c.website || c.email || c.phone || c.socials.length > 0);
}

/** Stops models from inventing URLs, emails, phone numbers and handles. */
export function contactPolicySection(kit: Pick<BrandKit, "brand" | "social">): string {
  const c = contactDetails(kit);
  if (!hasContactDetails(kit)) {
    return [
      "## Contact details — do not fabricate",
      "This brand has not provided any verified contact details.",
      "- Do not invent or guess a website, email, phone number or social handle.",
      "- Do not ask readers to email, call, visit a site, DM, or follow an @handle.",
      '- If a CTA is needed, use a non-contact action ("save this post", "share with your team").',
    ].join("\n");
  }
  const lines = ["## Verified contact details"];
  if (c.website) lines.push(`- Website: ${c.website}`);
  if (c.email) lines.push(`- Email: ${c.email}`);
  if (c.phone) lines.push(`- Phone: ${c.phone}`);
  for (const s of c.socials) lines.push(`- ${s.channel}: ${s.handle}`);
  lines.push(
    "",
    "Use these values exactly as written if you reference contact information. Do not mention any channel that is not listed.",
  );
  return lines.join("\n");
}
