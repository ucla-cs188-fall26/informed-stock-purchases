
export type ControversyArticle = {
  title: string;
  description: string | null;
  url: string;
  source: string;
  publishedAt: string;
};

// Hardcoded controversy data for the demo.
const DEMO_CONTROVERSIES: Record<string, ControversyArticle[]> = {
'Apple Inc.': [
    {
      title: 'Apple Faces Antitrust Scrutiny',
      description: 'Regulators have raised concerns about competition and restrictions within Apple’s ecosystem.',
      url: '',
      source: 'Demo content',
      publishedAt: '2026-11-01T12:00:00Z',
    },
    {
      title: 'Apple App Store Policies Draw Criticism',
      description: 'Developers and regulators have questioned Apple’s App Store fees and distribution policies.',
      url: '',
      source: 'Demo content',
      publishedAt: '2026-10-20T12:00:00Z',
    },
    {
      title: 'Apple Supply Chain Labor Concerns',
      description: 'Labor practices and working conditions in electronics manufacturing have drawn scrutiny.',
      url: '',
      source: 'Demo content',
      publishedAt: '2026-10-10T12:00:00Z',
    },
  ],
  'Microsoft Corporation': [
    {
        title: 'Microsoft Faces Competition Scrutiny',
      description: 'Regulators have examined Microsoft’s position in cloud computing and software markets.',
      url: '',
      source: 'Demo content',
      publishedAt: '2026-11-01T12:00:00Z',
    },
  ],
  'Tesla Inc.': [
    {
      title: 'Tesla Faces Vehicle Safety Scrutiny',
      description: 'Regulators have investigated safety concerns involving driver-assistance technology.',
      url: '',
      source: 'Demo content',
      publishedAt: '2026-11-01T12:00:00Z',
    },
  ],
};

export async function getControversies(companyName: string): Promise<ControversyArticle[]> {
  return DEMO_CONTROVERSIES[companyName] ?? [];
}
