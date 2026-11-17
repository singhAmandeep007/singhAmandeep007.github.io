/**
 * Schema.org JSON-LD graph. Search engines and LLM crawlers use it to connect the person,
 * this site, and the profiles in `sameAs` into one entity.
 *
 * @example
 *   <script type="application/ld+json" set:html={JSON.stringify(personGraph())} />
 */
import { education, experience, profile, skills } from "@/data/profile";
import { getBadges } from "@/lib/portfolio";

export const PERSON_ID = `${profile.site}/#person`;
export const WEBSITE_ID = `${profile.site}/#website`;

/** Person + WebSite nodes, included on every page. */
export function personGraph() {
  const current = experience.find((role) => role.end === null);
  const { certifications } = getBadges();

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Person",
        "@id": PERSON_ID,
        name: profile.name,
        givenName: profile.givenName,
        familyName: profile.familyName,
        url: profile.site,
        image: `${profile.site}/profilePic.webp`,
        email: `mailto:${profile.email}`,
        jobTitle: profile.title,
        description: profile.intro,
        address: {
          "@type": "PostalAddress",
          addressLocality: profile.location.city,
          addressCountry: profile.location.countryCode,
        },
        worksFor: current ? { "@type": "Organization", name: current.company, url: current.companyUrl } : undefined,
        alumniOf: [...new Set(education.map((entry) => entry.school))].map((name) => ({
          "@type": "CollegeOrUniversity",
          name,
        })),
        knowsAbout: skills.flatMap((group) => group.items),
        hasCredential: certifications.map((badge) => ({
          "@type": "EducationalOccupationalCredential",
          name: badge.name,
          credentialCategory: "certification",
          recognizedBy: { "@type": "Organization", name: badge.issuer },
          url: badge.url,
        })),
        sameAs: Object.values(profile.links).map((link) => link.url),
      },
      {
        "@type": "WebSite",
        "@id": WEBSITE_ID,
        url: profile.site,
        name: profile.name,
        description: profile.tagline,
        publisher: { "@id": PERSON_ID },
        inLanguage: "en",
      },
    ],
  };
}

/** Extra node for a case study page, authored by the person above. */
export function caseStudyNode(input: { title: string; summary: string; url: string; keywords: string[] }) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: input.title,
    description: input.summary,
    url: input.url,
    keywords: input.keywords.join(", "),
    author: { "@id": PERSON_ID },
    isPartOf: { "@id": WEBSITE_ID },
  };
}
