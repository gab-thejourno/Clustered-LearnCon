import { CheckCircle2, RotateCcw, Save } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { adminApi } from '../lib/api.ts';
import { DEFAULT_SITE_CONTENT, type SiteContent } from '../lib/siteContent.ts';

interface SecretariatSiteContentEditorProps {
  token: string;
  initialContent: SiteContent;
  onSaved: (updated: SiteContent) => void;
  onSessionExpired?: () => void;
}

interface FieldConfig {
  key: keyof SiteContent;
  label: string;
  multiline?: boolean;
  placeholder?: string;
}

const SECTION_GROUPS: Array<{
  title: string;
  description: string;
  accentColor: string;
  fields: FieldConfig[];
}> = [
  {
    title: 'Header & Hero Banner',
    description: 'Primary title, regional label, and welcome copy at the top of the home page.',
    accentColor: '#2563EB',
    fields: [
      { key: 'headerTitle', label: 'Header Brand Title' },
      { key: 'heroEyebrow', label: 'Cluster Eyebrow Label' },
      { key: 'heroTitle', label: 'Main Hero Headline' },
      { key: 'heroDescription', label: 'Hero Intro Description', multiline: true },
      { key: 'heroLogoTitle', label: 'Hero Logo Card Title (shown when no photo is set)' },
      { key: 'heroLogoSubtitle', label: 'Hero Logo Card Subtitle' },
    ],
  },
  {
    title: 'Highlights Today, Video Highlights & Gallery',
    description: 'Section headings and descriptions for homepage highlights, video reels, and the public gallery page.',
    accentColor: '#F59E0B',
    fields: [
      { key: 'topEyebrow', label: 'Highlights Today Eyebrow' },
      { key: 'topTitle', label: 'Highlights Today Heading' },
      { key: 'topDescription', label: 'Highlights Today Description', multiline: true },
      { key: 'videoEyebrow', label: 'Video Highlights Eyebrow' },
      { key: 'videoTitle', label: 'Video Highlights Heading' },
      { key: 'videoDescription', label: 'Video Highlights Description', multiline: true },
      { key: 'galleryEyebrow', label: 'Featured Uploads Page Eyebrow' },
      { key: 'galleryTitle', label: 'Featured Uploads Page Heading' },
    ],
  },
  {
    title: 'Adopted & Deliberation Resolutions',
    description: 'Headings and summary text for the two policy repository sections.',
    accentColor: '#E11D48',
    fields: [
      { key: 'adoptedEyebrow', label: 'Adopted Resolutions Eyebrow' },
      { key: 'adoptedTitle', label: 'Adopted Resolutions Heading' },
      { key: 'adoptedDescription', label: 'Adopted Resolutions Description', multiline: true },
      { key: 'deliberationEyebrow', label: 'Deliberation Eyebrow' },
      { key: 'deliberationTitle', label: 'Deliberation Heading' },
      { key: 'deliberationDescription', label: 'Deliberation Description', multiline: true },
    ],
  },
  {
    title: 'Reminders, Maps, Rules & Program Kit Page',
    description:
      'All content shown on the Reminders & Program Kit page. Paste any Facebook post URL, Google Maps link, Google Drive link, or write [Link Label](https://...) inside text fields to create clickable hyperlinks.',
    accentColor: '#2563EB',
    fields: [
      { key: 'guideEyebrow', label: 'Page Eyebrow Label' },
      { key: 'guideTitle', label: 'Page Main Heading' },
      { key: 'guideDescription', label: 'Page Intro Description', multiline: true },
      { key: 'guideRemindersTitle', label: 'Reminders Section Title' },
      {
        key: 'guideRemindersBody',
        label: 'Reminders Content (links & [Label](https://...) become clickable)',
        multiline: true,
      },
      {
        key: 'guideRemindersLinkUrl',
        label: 'Reminders Button Link / Facebook Post URL (Optional)',
        placeholder: 'https://www.facebook.com/... or https://drive.google.com/...',
      },
      {
        key: 'guideRemindersLinkLabel',
        label: 'Reminders Button Label (Optional)',
        placeholder: 'Open Reminders / Facebook Post',
      },
      { key: 'guideMapsTitle', label: 'Maps Section Title' },
      {
        key: 'guideMapsBody',
        label: 'Maps & Venue Notes (links & [Label](https://...) become clickable)',
        multiline: true,
      },
      {
        key: 'guideMapsLinkUrl',
        label: 'Maps Button Link / Facebook Post URL (Optional)',
        placeholder: 'https://www.facebook.com/... or https://maps.google.com/...',
      },
      {
        key: 'guideMapsLinkLabel',
        label: 'Maps Button Label (Optional)',
        placeholder: 'Open Map / Facebook Post',
      },
      {
        key: 'guideMapsImageUrl',
        label: 'Embedded Map Image URL (Optional)',
        placeholder: 'https://... or /api/media/photos/...',
      },
      { key: 'guideRulesTitle', label: 'Rules & Regulations Title' },
      {
        key: 'guideRulesBody',
        label: 'Rules & Regulations Content (links & [Label](https://...) become clickable)',
        multiline: true,
      },
      {
        key: 'guideRulesLinkUrl',
        label: 'Rules Button Link / Facebook Post URL (Optional)',
        placeholder: 'https://www.facebook.com/... or https://drive.google.com/...',
      },
      {
        key: 'guideRulesLinkLabel',
        label: 'Rules Button Label (Optional)',
        placeholder: 'Open Rules / Facebook Post',
      },
      { key: 'guideKitTitle', label: 'Program Kit Section Title' },
      {
        key: 'guideKitBody',
        label: 'Program Kit Overview / Schedule Notes (links & [Label](https://...) become clickable)',
        multiline: true,
      },
      {
        key: 'guideKitLinkUrl',
        label: 'Program Kit Button Link / Facebook or Drive URL (Optional)',
        placeholder: 'https://drive.google.com/... or https://www.facebook.com/...',
      },
      {
        key: 'guideKitLinkLabel',
        label: 'Program Kit Button Label (Optional)',
        placeholder: 'Open Program Kit (Google Drive)',
      },
    ],
  },
  {
    title: 'About Section & Four Pillars',
    description: 'Overview paragraphs, temporary logo card text, and the four convergence summary items.',
    accentColor: '#16A34A',
    fields: [
      { key: 'aboutEyebrow', label: 'About Eyebrow' },
      { key: 'aboutTitle', label: 'About Heading' },
      { key: 'aboutParagraph1', label: 'About Paragraph 1', multiline: true },
      { key: 'aboutParagraph2', label: 'About Paragraph 2', multiline: true },
      { key: 'aboutCardTitle', label: 'About Logo Card Title (shown when no photo is set)' },
      { key: 'aboutCardSubtitle', label: 'About Logo Card Subtitle' },
      { key: 'aboutPillar1Label', label: 'Pillar 1 Label (Blue)' },
      { key: 'aboutPillar1Value', label: 'Pillar 1 Value' },
      { key: 'aboutPillar2Label', label: 'Pillar 2 Label (Red)' },
      { key: 'aboutPillar2Value', label: 'Pillar 2 Value' },
      { key: 'aboutPillar3Label', label: 'Pillar 3 Label (Gold)' },
      { key: 'aboutPillar3Value', label: 'Pillar 3 Value' },
      { key: 'aboutPillar4Label', label: 'Pillar 4 Label (Green)' },
      { key: 'aboutPillar4Value', label: 'Pillar 4 Value' },
    ],
  },
  {
    title: 'Footer Text',
    description: 'Organization name and archival subtitle shown at the bottom of the public site.',
    accentColor: '#2563EB',
    fields: [
      { key: 'footerTitle', label: 'Footer Organization Title' },
      { key: 'footerSubtitle', label: 'Footer Subtitle' },
    ],
  },
];

export function SecretariatSiteContentEditor({
  token,
  initialContent,
  onSaved,
  onSessionExpired,
}: SecretariatSiteContentEditorProps) {
  const [formState, setFormState] = useState<SiteContent>(initialContent);
  const [saving, setSaving] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    setFormState(initialContent);
  }, [initialContent]);

  const handleFieldChange = (key: keyof SiteContent, value: string) => {
    setFormState((prev) => ({ ...prev, [key]: value }));
    setError('');
    setSuccessMsg('');
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccessMsg('');
    try {
      const updated = await adminApi.updateSiteContent(token, { content: formState });
      setFormState(updated);
      onSaved(updated);
      setSuccessMsg('Main page text updated and published to the public site.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save main page text.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    setSaving(true);
    setError('');
    setSuccessMsg('');
    try {
      const updated = await adminApi.updateSiteContent(token, { reset: true });
      setFormState(updated);
      onSaved(updated);
      setConfirmingReset(false);
      setSuccessMsg('Main page text restored to default copy.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset main page text.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-[#E2DDD5] bg-white p-5">
        <div>
          <h2 className="font-display text-lg font-bold text-[#18181B]">
            Main Page &amp; Program Kit Content Editor
          </h2>
          <p className="mt-1 text-xs text-[#57534E]">
            Customize headlines, Reminders, Maps, Rules &amp; Regulations, Program Kit links, and
            footer copy. Changes take effect immediately after saving.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {confirmingReset ? (
            <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5">
              <span className="text-xs font-medium text-amber-950">Restore defaults?</span>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleResetDefaults()}
                className="rounded-md bg-amber-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-950 disabled:opacity-60"
              >
                Confirm
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmingReset(false)}
                className="rounded-md border border-[#D6D0C4] bg-white px-2.5 py-1 text-xs font-medium text-[#44403C]"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => setConfirmingReset(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6D0C4] bg-[#F9F7F3] px-3.5 py-2 text-xs font-medium text-[#44403C] hover:border-[#18181B] disabled:opacity-60"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Defaults</span>
            </button>
          )}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'Saving...' : 'Save Page Text'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <span>{error}</span>
          {onSessionExpired && error.toLowerCase().includes('session') && (
            <button
              type="button"
              onClick={onSessionExpired}
              className="rounded-md bg-red-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-900"
            >
              Sign In Again
            </button>
          )}
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="space-y-6">
        {SECTION_GROUPS.map((group) => (
          <section
            key={group.title}
            className="rounded-xl border border-[#E2DDD5] bg-white p-6"
            style={{ borderTopWidth: '3px', borderTopColor: group.accentColor }}
          >
            <h3 className="font-display text-base font-bold text-[#18181B]">{group.title}</h3>
            <p className="mt-1 text-xs text-[#57534E]">{group.description}</p>

            <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
              {group.fields.map((field) => {
                const isWide = Boolean(field.multiline);
                const inputId = `site-content-${field.key}`;
                return (
                  <div key={field.key} className={isWide ? 'md:col-span-2' : ''}>
                    <label
                      htmlFor={inputId}
                      className="block text-xs font-medium text-[#44403C] mb-1.5"
                    >
                      {field.label}
                    </label>
                    {field.multiline ? (
                      <textarea
                        id={inputId}
                        rows={4}
                        maxLength={5000}
                        value={formState[field.key]}
                        onChange={(e) => handleFieldChange(field.key, e.target.value)}
                        placeholder={field.placeholder || DEFAULT_SITE_CONTENT[field.key]}
                        className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F7F3] px-3.5 py-2 text-sm text-[#18181B] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                      />
                    ) : (
                      <input
                        id={inputId}
                        type="text"
                        maxLength={1000}
                        value={formState[field.key]}
                        onChange={(e) => handleFieldChange(field.key, e.target.value)}
                        placeholder={field.placeholder || DEFAULT_SITE_CONTENT[field.key]}
                        className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F7F3] px-3.5 py-2 text-sm text-[#18181B] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          <span>{saving ? 'Saving...' : 'Save Page Text'}</span>
        </button>
      </div>
    </form>
  );
}
