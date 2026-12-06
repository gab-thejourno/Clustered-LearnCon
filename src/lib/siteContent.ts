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
  guideEyebrow: string;
  guideTitle: string;
  guideDescription: string;
  guideRemindersTitle: string;
  guideRemindersBody: string;
  guideRemindersLinkUrl: string;
  guideRemindersLinkLabel: string;
  guideMapsTitle: string;
  guideMapsBody: string;
  guideMapsLinkUrl: string;
  guideMapsLinkLabel: string;
  guideMapsImageUrl: string;
  guideRulesTitle: string;
  guideRulesBody: string;
  guideRulesLinkUrl: string;
  guideRulesLinkLabel: string;
  guideKitTitle: string;
  guideKitBody: string;
  guideKitLinkUrl: string;
  guideKitLinkLabel: string;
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
  guideEyebrow: 'Delegate Guide · Dec 5–8',
  guideTitle: 'Reminders, Maps, Rules & Program Kit',
  guideDescription:
    'Essential participant reminders, venue maps, house rules and regulations, and official program kit materials for Cluster 4 – Mindanao delegates.',
  guideRemindersTitle: 'Important Reminders',
  guideRemindersBody:
    '• Wear your official Convergence ID badge at all times inside the venue and during external activities.\n• Arrive at least 15 minutes before morning plenary sessions and committee workshops.\n• Coordinate with your regional delegation head and Secretariat desk for attendance and documentation updates.\n• Keep hydration bottles, notebooks, and digital devices charged for full-day sessions.',
  guideRemindersLinkUrl: '',
  guideRemindersLinkLabel: 'Open Reminders / Post',
  guideMapsTitle: 'Venue & Campus Maps',
  guideMapsBody:
    'Use the venue directory and map references below to locate registration desks, plenary halls, breakout rooms, billeting quarters, and medical stations.',
  guideMapsLinkUrl: '',
  guideMapsLinkLabel: 'Open Map / Facebook Post',
  guideMapsImageUrl: '',
  guideRulesTitle: 'Rules and Regulations',
  guideRulesBody:
    '• Observe parliamentary decorum, mutual respect, and inclusive dialogue throughout all plenary deliberations.\n• Adhere strictly to posted curfew hours, billeting guidelines, and venue safety protocols.\n• Properly credit regional delegations and follow ethical media guidelines when capturing event documentation.\n• Report any safety, health, or logistics concerns immediately to the Convergence Secretariat.',
  guideRulesLinkUrl: '',
  guideRulesLinkLabel: 'Open Rules / Post',
  guideKitTitle: 'Official Program Kit',
  guideKitBody:
    'Access the complete schedule of activities (Dec 5–8), session guides, committee assignments, and downloadable delegate resources prepared by the Secretariat.',
  guideKitLinkUrl: '',
  guideKitLinkLabel: 'Open Program Kit (Google Drive)',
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

export const OPTIONAL_SITE_CONTENT_KEYS = new Set<keyof SiteContent>([
  'heroDescription',
  'heroPrimaryCta',
  'heroSecondaryCta',
  'topDescription',
  'videoDescription',
  'adoptedDescription',
  'deliberationDescription',
  'guideDescription',
  'guideRemindersBody',
  'guideRemindersLinkUrl',
  'guideRemindersLinkLabel',
  'guideMapsBody',
  'guideMapsLinkUrl',
  'guideMapsLinkLabel',
  'guideMapsImageUrl',
  'guideRulesBody',
  'guideRulesLinkUrl',
  'guideRulesLinkLabel',
  'guideKitBody',
  'guideKitLinkUrl',
  'guideKitLinkLabel',
  'aboutParagraph2',
]);
