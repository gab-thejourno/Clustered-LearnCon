export interface SiteContent {
  headerTitle: string;
  heroEyebrow: string;
  heroTitle: string;
  heroDescription: string;
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  heroLogoTitle: string;
  heroLogoSubtitle: string;
  topEyebrow: string;
  topTitle: string;
  topDescription: string;
  videoEyebrow: string;
  videoTitle: string;
  videoDescription: string;
  galleryEyebrow: string;
  galleryTitle: string;
  adoptedEyebrow: string;
  adoptedTitle: string;
  adoptedDescription: string;
  deliberationEyebrow: string;
  deliberationTitle: string;
  deliberationDescription: string;
  aboutEyebrow: string;
  aboutTitle: string;
  aboutParagraph1: string;
  aboutParagraph2: string;
  aboutCardTitle: string;
  aboutCardSubtitle: string;
  aboutPillar1Label: string;
  aboutPillar1Value: string;
  aboutPillar2Label: string;
  aboutPillar2Value: string;
  aboutPillar3Label: string;
  aboutPillar3Value: string;
  aboutPillar4Label: string;
  aboutPillar4Value: string;
  footerTitle: string;
  footerSubtitle: string;
}

export const DEFAULT_SITE_CONTENT: SiteContent = {
  headerTitle: 'Cluster 4 Convergence',
  heroEyebrow: 'Cluster 4 – Mindanao Cluster',
  heroTitle: 'Clustered Regional Learners Convergence',
  heroDescription:
    'The official digital archive and policy repository documenting the assemblies, collaborative workshops, learner-led initiatives, and regional resolutions of student leaders across Mindanao.',
  heroPrimaryCta: 'Browse Documentation',
  heroSecondaryCta: 'Adopted Resolutions',
  heroLogoTitle: "Learners' Convergence Philippines",
  heroLogoSubtitle: 'Cluster 4 – Mindanao Cluster · Official Documentation Portal',
  topEyebrow: 'Secretariat Curated Distinction',
  topTitle: 'Highlights Today',
  topDescription:
    'Outstanding documentation selected by the Convergence Secretariat for exemplary regional leadership, documentation clarity, and learner participation.',
  videoEyebrow: 'Official Convergence Reels',
  videoTitle: 'Video Highlights',
  videoDescription:
    'Embedded YouTube recaps, plenary sessions, and regional stories curated by the Secretariat.',
  galleryEyebrow: 'Centralized Media Archive',
  galleryTitle: 'Featured Uploads & Public Gallery',
  adoptedEyebrow: 'Official Policy Archive · Ratified',
  adoptedTitle: 'Adopted Resolutions',
  adoptedDescription:
    'Ratified resolutions formally adopted by the Clustered Regional Learners Convergence – Cluster 4 (Mindanao Cluster).',
  deliberationEyebrow: 'Active Committee & Plenary Docket',
  deliberationTitle: 'Resolutions for Deliberation',
  deliberationDescription:
    'Proposed regional resolutions currently undergoing committee review, stakeholder consultation, and plenary deliberation.',
  aboutEyebrow: 'About the Convergence',
  aboutTitle: 'Empowering Learner Governance Across Cluster 4 – Mindanao',
  aboutParagraph1:
    'The Clustered Regional Learners Convergence – Cluster 4 (Mindanao Cluster) brings together elected learner leaders, division representatives, and youth advocates from across Mindanao to collaborate on learner rights, campus governance, civic participation, and sustainable community programs.',
  aboutParagraph2:
    'This digital repository serves as the permanent public record of the convergence—preserving visual documentation from workshops, cultural exchanges, and regional presentations alongside both formally adopted resolutions and drafts under plenary deliberation.',
  aboutCardTitle: 'Cluster 4 – Mindanao Cluster',
  aboutCardSubtitle: 'Regional Youth Leadership Assembly',
  aboutPillar1Label: 'Cluster Scope',
  aboutPillar1Value: 'Mindanao Regions',
  aboutPillar2Label: 'Deliberation',
  aboutPillar2Value: 'Learner Voice',
  aboutPillar3Label: 'Documentation',
  aboutPillar3Value: 'Photos & Videos',
  aboutPillar4Label: 'Policy Outputs',
  aboutPillar4Value: 'Adopted Resolutions',
  footerTitle: 'Clustered Regional Learners Convergence – Cluster 4 (Mindanao Cluster)',
  footerSubtitle: 'Official Regional Youth Leadership Documentation & Resolutions Archive',
};

export const SITE_CONTENT_KEYS = Object.keys(DEFAULT_SITE_CONTENT) as Array<keyof SiteContent>;
