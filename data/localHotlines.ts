export type LocalHotline = {
  municipality: string;
  group: 'police' | 'fire' | 'disaster' | 'medical';
  name: string;
  displayNumber: string;
  dialNumber: string;
  note?: string;
};

export type LocalHotlineDirectory = { municipality: string; sourceUrl: string; contacts: LocalHotline[] };

const directories: Record<string, LocalHotlineDirectory> = {
  jimenez: {
    municipality: 'Jimenez',
    sourceUrl: 'https://lgujimenez.gov.ph/mdrrmo/',
    contacts: [
      { municipality: 'Jimenez', group: 'disaster', name: 'Jimenez Municipal DRRM Office', displayNumber: '0929-492-2255', dialNumber: '09294922255' },
      { municipality: 'Jimenez', group: 'disaster', name: 'Jimenez Municipal DRRM Office', displayNumber: '0966-366-0916', dialNumber: '09663660916' },
      { municipality: 'Jimenez', group: 'disaster', name: 'Jimenez Municipal DRRM Office', displayNumber: '(088) 272-3452', dialNumber: '0882723452' },
      { municipality: 'Jimenez', group: 'disaster', name: 'Jimenez Municipal DRRM Office', displayNumber: '(088) 545-0460', dialNumber: '0885450460' },
      { municipality: 'Jimenez', group: 'medical', name: 'Jimenez Rural Health Unit', displayNumber: '(088) 545-0129', dialNumber: '0885450129' },
      { municipality: 'Jimenez', group: 'medical', name: 'Jimenez Rural Health Unit', displayNumber: '(088) 272-3532', dialNumber: '0882723532' },
      { municipality: 'Jimenez', group: 'medical', name: 'Jimenez Rural Health Unit', displayNumber: '(088) 545-0406', dialNumber: '0885450406' },
    ],
  },
  clarin: {
    municipality: 'Clarin',
    sourceUrl: 'https://clarinmisocc.gov.ph/local-disaster-risk-and-reduction-management/',
    contacts: [
      { municipality: 'Clarin', group: 'disaster', name: 'Clarin Local DRRMO', displayNumber: '0938-002-5372', dialNumber: '09380025372' },
    ],
  },
  oroquieta: {
    municipality: 'Oroquieta City',
    sourceUrl: 'https://oroquietacity.gov.ph/contact/',
    contacts: [
      { municipality: 'Oroquieta City', group: 'disaster', name: 'Oroquieta City CDRRMO', displayNumber: '(088) 586-0454', dialNumber: '0885860454' },
      { municipality: 'Oroquieta City', group: 'disaster', name: 'Oroquieta City CDRRMO', displayNumber: '(088) 586-1743', dialNumber: '0885861743' },
      { municipality: 'Oroquieta City', group: 'medical', name: 'Oroquieta City Health Office', displayNumber: '(088) 531-1094', dialNumber: '0885311094' },
    ],
  },
  tangub: {
    municipality: 'Tangub City',
    sourceUrl: 'https://www.tangubcity.gov.ph/quick-links/contact-us',
    contacts: [
      { municipality: 'Tangub City', group: 'police', name: 'PNP Tangub', displayNumber: '0910-785-9787', dialNumber: '09107859787' },
      { municipality: 'Tangub City', group: 'police', name: 'PNP Tangub', displayNumber: '(088) 354-1430', dialNumber: '0883541430' },
      { municipality: 'Tangub City', group: 'fire', name: 'Tangub City Fire Department', displayNumber: '0946-427-8814', dialNumber: '09464278814' },
      { municipality: 'Tangub City', group: 'fire', name: 'Tangub City Fire Department', displayNumber: '(088) 545-0500', dialNumber: '0885450500' },
      { municipality: 'Tangub City', group: 'disaster', name: 'Tangub City CDRRMC', displayNumber: '0919-008-8265', dialNumber: '09190088265' },
      { municipality: 'Tangub City', group: 'medical', name: 'Doña Maria D. Tan Memorial Hospital', displayNumber: '0997-236-5039', dialNumber: '09972365039' },
      { municipality: 'Tangub City', group: 'medical', name: 'Doña Maria D. Tan Memorial Hospital', displayNumber: '0938-131-5755', dialNumber: '09381315755' },
      { municipality: 'Tangub City', group: 'medical', name: 'City Health Office', displayNumber: '(088) 521-3734', dialNumber: '0885213734' },
      { municipality: 'Tangub City', group: 'medical', name: 'Red Cross Tangub', displayNumber: '(088) 395-3162', dialNumber: '0883953162' },
    ],
  },
};

function normalizeMunicipality(value?: string) {
  return (value ?? '').normalize('NFKC').toLocaleLowerCase().replace(/\bcity\b/g, '').replace(/\s+/g, ' ').trim();
}

export function getLocalHotlineDirectory(municipality?: string) {
  const key = normalizeMunicipality(municipality);
  return directories[key] ?? null;
}
