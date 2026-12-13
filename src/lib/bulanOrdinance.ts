export type GasPriceTier = 'provisional' | '50-59' | '60-69' | '70-79' | '80-89' | '90-99';

export interface GasPriceTierOption {
  id: GasPriceTier;
  label: string;
  shortLabel: string;
}

export const GAS_PRICE_TIERS: GasPriceTierOption[] = [
  { id: '50-59', label: '₱50.00 – ₱59.00 / L (Unleaded)', shortLabel: '₱50–59' },
  { id: '60-69', label: '₱60.00 – ₱69.00 / L (Unleaded)', shortLabel: '₱60–69' },
  { id: '70-79', label: '₱70.00 – ₱79.00 / L (Unleaded)', shortLabel: '₱70–79' },
  { id: '80-89', label: '₱80.00 – ₱89.00 / L (Unleaded)', shortLabel: '₱80–89' },
  { id: '90-99', label: '₱90.00 – ₱99.00 / L (Unleaded)', shortLabel: '₱90–99' },
  { id: 'provisional', label: 'Emergency / Provisional (COVID)', shortLabel: 'Emergency' },
];

export interface OrdinanceRouteFare {
  id: string;
  route: string;
  distanceKm: number | null;
  distanceLabel: string;
  fares: Record<GasPriceTier, number>;
}

// Official Fare Tariff under Municipal Ordinance No. 2022-21, Sangguniang Bayan of Bulan, Sorsogon
// Author: Coun. Joefrey O. Azur; Co-Author: All SB Members
export const BULAN_ORDINANCE_ROUTES: OrdinanceRouteFare[] = [
  {
    id: 'poblacion',
    route: 'Sa sulod san POBLACION (Zone 1 – Zone 8, Aquino, Libertad, Obrero, Managanaga)',
    distanceKm: 1.5,
    distanceLabel: 'Within Poblacion',
    fares: { provisional: 16, '50-59': 8, '60-69': 9, '70-79': 14, '80-89': 19, '90-99': 24 },
  },
  {
    id: 'abad-santos',
    route: 'ABAD SANTOS',
    distanceKm: 9.0,
    distanceLabel: '9.0 km',
    fares: { provisional: 36, '50-59': 20, '60-69': 35, '70-79': 40, '80-89': 45, '90-99': 50 },
  },
  {
    id: 'a-bonifacio',
    route: 'A. BONIFACIO',
    distanceKm: 3.5,
    distanceLabel: '3.5 km',
    fares: { provisional: 24, '50-59': 14, '60-69': 19, '70-79': 24, '80-89': 29, '90-99': 34 },
  },
  {
    id: 'antipolo',
    route: 'ANTIPOLO',
    distanceKm: 7.0,
    distanceLabel: '7.0 km',
    fares: { provisional: 40, '50-59': 18, '60-69': 23, '70-79': 28, '80-89': 33, '90-99': 38 },
  },
  {
    id: 'beguin',
    route: 'BEGUIN',
    distanceKm: 6.0,
    distanceLabel: '6.0 km',
    fares: { provisional: 50, '50-59': 25, '60-69': 35, '70-79': 40, '80-89': 50, '90-99': 50 },
  },
  {
    id: 'bical',
    route: 'BICAL',
    distanceKm: 11.0,
    distanceLabel: '11.0 km',
    fares: { provisional: 60, '50-59': 30, '60-69': 45, '70-79': 50, '80-89': 60, '90-99': 65 },
  },
  {
    id: 'bliss',
    route: 'BLISS',
    distanceKm: 3.0,
    distanceLabel: '3.0 km',
    fares: { provisional: 20, '50-59': 10, '60-69': 15, '70-79': 20, '80-89': 25, '90-99': 30 },
  },
  {
    id: 'bonga',
    route: 'BONGA',
    distanceKm: 17.5,
    distanceLabel: '17.5 km',
    fares: { provisional: 50, '50-59': 25, '60-69': 44, '70-79': 49, '80-89': 54, '90-99': 59 },
  },
  {
    id: 'butag',
    route: 'BUTAG',
    distanceKm: 12.0,
    distanceLabel: '12.0 km',
    fares: { provisional: 50, '50-59': 25, '60-69': 45, '70-79': 50, '80-89': 55, '90-99': 60 },
  },
  {
    id: 'cadandanan',
    route: 'CADANDANAN',
    distanceKm: 11.0,
    distanceLabel: '11.0 km',
    fares: { provisional: 60, '50-59': 40, '60-69': 45, '70-79': 50, '80-89': 55, '90-99': 60 },
  },
  {
    id: 'calomagon',
    route: 'CALOMAGON',
    distanceKm: 5.5,
    distanceLabel: '5.5 km',
    fares: { provisional: 30, '50-59': 20, '60-69': 25, '70-79': 30, '80-89': 35, '90-99': 40 },
  },
  {
    id: 'calpi',
    route: 'CALPI',
    distanceKm: 12.0,
    distanceLabel: '12.0 km',
    fares: { provisional: 60, '50-59': 28, '60-69': 33, '70-79': 38, '80-89': 43, '90-99': 48 },
  },
  {
    id: 'cocokabitan',
    route: 'COCOKABITAN',
    distanceKm: 14.5,
    distanceLabel: '14.5 km',
    fares: { provisional: 70, '50-59': 60, '60-69': 65, '70-79': 70, '80-89': 75, '90-99': 80 },
  },
  {
    id: 'daganas',
    route: 'DAGANAS',
    distanceKm: 16.0,
    distanceLabel: '16.0 km',
    fares: { provisional: 60, '50-59': 40, '60-69': 45, '70-79': 50, '80-89': 55, '90-99': 60 },
  },
  {
    id: 'danao',
    route: 'DANAO',
    distanceKm: 17.0,
    distanceLabel: '17.0 km',
    fares: { provisional: 65, '50-59': 30, '60-69': 50, '70-79': 55, '80-89': 60, '90-99': 65 },
  },
  {
    id: 'dolos',
    route: 'DOLOS',
    distanceKm: 14.0,
    distanceLabel: '14.0 km',
    fares: { provisional: 65, '50-59': 32, '60-69': 37, '70-79': 42, '80-89': 47, '90-99': 52 },
  },
  {
    id: 'e-quirino',
    route: 'E. QUIRINO',
    distanceKm: 11.0,
    distanceLabel: '11.0 km',
    fares: { provisional: 40, '50-59': 26, '60-69': 31, '70-79': 36, '80-89': 41, '90-99': 46 },
  },
  {
    id: 'fabrica',
    route: 'FABRICA',
    distanceKm: 3.0,
    distanceLabel: '3.0 km',
    fares: { provisional: 20, '50-59': 10, '60-69': 15, '70-79': 20, '80-89': 25, '90-99': 30 },
  },
  {
    id: 'g-del-pilar',
    route: 'G. DEL PILAR',
    distanceKm: 5.5,
    distanceLabel: '5.5 km',
    fares: { provisional: 30, '50-59': 15, '60-69': 20, '70-79': 25, '80-89': 30, '90-99': 35 },
  },
  {
    id: 'gate-ibaba',
    route: 'GATE (IBABA)',
    distanceKm: 14.0,
    distanceLabel: '14.0 km',
    fares: { provisional: 40, '50-59': 40, '60-69': 45, '70-79': 50, '80-89': 55, '90-99': 60 },
  },
  {
    id: 'gate-itaas',
    route: 'GATE (ITAAS)',
    distanceKm: 5.2,
    distanceLabel: '5.2 km',
    fares: { provisional: 30, '50-59': 28, '60-69': 33, '70-79': 38, '80-89': 43, '90-99': 48 },
  },
  {
    id: 'ics',
    route: 'ICS',
    distanceKm: 3.0,
    distanceLabel: '3.0 km',
    fares: { provisional: 20, '50-59': 10, '60-69': 15, '70-79': 20, '80-89': 25, '90-99': 30 },
  },
  {
    id: 'inararan',
    route: 'INARARAN',
    distanceKm: 3.5,
    distanceLabel: '3.5 km',
    fares: { provisional: 24, '50-59': 16, '60-69': 18, '70-79': 20, '80-89': 23, '90-99': 25 },
  },
  {
    id: 'jp-laurel-central',
    route: 'J.P. LAUREL (CENTRAL)',
    distanceKm: 1.0,
    distanceLabel: '1.0 km',
    fares: { provisional: 18, '50-59': 9, '60-69': 11, '70-79': 16, '80-89': 21, '90-99': 26 },
  },
  {
    id: 'jp-laurel-tahimik',
    route: 'J.P. LAUREL (TAHIMIK)',
    distanceKm: 2.0,
    distanceLabel: '2.0 km',
    fares: { provisional: 20, '50-59': 10, '60-69': 12, '70-79': 18, '80-89': 23, '90-99': 28 },
  },
  {
    id: 'jamorawon',
    route: 'JAMORAWON',
    distanceKm: 7.5,
    distanceLabel: '7.5 km',
    fares: { provisional: 40, '50-59': 20, '60-69': 22, '70-79': 29, '80-89': 34, '90-99': 39 },
  },
  {
    id: 'lajong',
    route: 'LAJONG',
    distanceKm: 5.3,
    distanceLabel: '5.3 km',
    fares: { provisional: 24, '50-59': 15, '60-69': 20, '70-79': 25, '80-89': 25, '90-99': 30 },
  },
  {
    id: 'sitio-pawa-ics',
    route: 'Sitio Pawa / ICS',
    distanceKm: 3.0,
    distanceLabel: '3.0 km',
    fares: { provisional: 16, '50-59': 10, '60-69': 12, '70-79': 20, '80-89': 20, '90-99': 25 },
  },
  {
    id: 'm-roxas',
    route: 'M. ROXAS',
    distanceKm: 8.0,
    distanceLabel: '8.0 km',
    fares: { provisional: 40, '50-59': 30, '60-69': 40, '70-79': 40, '80-89': 45, '90-99': 50 },
  },
  {
    id: 'magsaysay',
    route: 'MAGSAYSAY',
    distanceKm: 7.0,
    distanceLabel: '7.0 km',
    fares: { provisional: 30, '50-59': 18, '60-69': 23, '70-79': 30, '80-89': 33, '90-99': 38 },
  },
  {
    id: 'magsaysay-kawilan',
    route: 'MAGSAYSAY SITIO KAWILAN',
    distanceKm: 9.0,
    distanceLabel: '9.0 km',
    fares: { provisional: 40, '50-59': 28, '60-69': 33, '70-79': 40, '80-89': 43, '90-99': 48 },
  },
  {
    id: 'monte-calvario',
    route: 'MONTE-CALVARIO',
    distanceKm: 9.0,
    distanceLabel: '9.0 km',
    fares: { provisional: 50, '50-59': 40, '60-69': 45, '70-79': 50, '80-89': 55, '90-99': 60 },
  },
  {
    id: 'n-roque',
    route: 'N. ROQUE',
    distanceKm: 7.0,
    distanceLabel: '7.0 km',
    fares: { provisional: 24, '50-59': 15, '60-69': 20, '70-79': 25, '80-89': 30, '90-99': 35 },
  },
  {
    id: 'nasuje',
    route: 'NASUJE',
    distanceKm: 5.5,
    distanceLabel: '5.5 km',
    fares: { provisional: 50, '50-59': 40, '60-69': 45, '70-79': 50, '80-89': 55, '90-99': 60 },
  },
  {
    id: 'namo',
    route: 'NAMO',
    distanceKm: 14.0,
    distanceLabel: '14.0 km',
    fares: { provisional: 50, '50-59': 40, '60-69': 45, '70-79': 50, '80-89': 55, '90-99': 60 },
  },
  {
    id: 'osmena',
    route: 'OSMEÑA',
    distanceKm: 3.0,
    distanceLabel: '3.0 km',
    fares: { provisional: 20, '50-59': 10, '60-69': 12, '70-79': 17, '80-89': 20, '90-99': 25 },
  },
  {
    id: 'oyango',
    route: 'OYANGO',
    distanceKm: 1.0,
    distanceLabel: '1.0 km',
    fares: { provisional: 16, '50-59': 8, '60-69': 10, '70-79': 16, '80-89': 21, '90-99': 26 },
  },
  {
    id: 'padre-diaz',
    route: 'PADRE DIAZ',
    distanceKm: 12.0,
    distanceLabel: '12.0 km',
    fares: { provisional: 70, '50-59': 60, '60-69': 65, '70-79': 70, '80-89': 75, '90-99': 80 },
  },
  {
    id: 'palale',
    route: 'PALALE',
    distanceKm: 9.0,
    distanceLabel: '9.0 km',
    fares: { provisional: 40, '50-59': 30, '60-69': 35, '70-79': 40, '80-89': 40, '90-99': 45 },
  },
  {
    id: 'pinaradan',
    route: 'PINARADAN',
    distanceKm: 14.0,
    distanceLabel: '14.0 km',
    fares: { provisional: 50, '50-59': 32, '60-69': 37, '70-79': 42, '80-89': 47, '90-99': 52 },
  },
  {
    id: 'recto',
    route: 'RECTO',
    distanceKm: 10.0,
    distanceLabel: '10.0 km',
    fares: { provisional: 50, '50-59': 24, '60-69': 29, '70-79': 34, '80-89': 39, '90-99': 44 },
  },
  {
    id: 'san-francisco',
    route: 'SAN FRANCISCO',
    distanceKm: 7.0,
    distanceLabel: '7.0 km',
    fares: { provisional: 36, '50-59': 18, '60-69': 23, '70-79': 30, '80-89': 33, '90-99': 38 },
  },
  {
    id: 'san-isidro-highway',
    route: 'SAN ISIDRO (HIGH WAY)',
    distanceKm: 8.0,
    distanceLabel: '8.0 km',
    fares: { provisional: 24, '50-59': 20, '60-69': 25, '70-79': 30, '80-89': 35, '90-99': 40 },
  },
  {
    id: 'san-isidro',
    route: 'SAN ISIDRO',
    distanceKm: 9.0,
    distanceLabel: '9.0 km',
    fares: { provisional: 25, '50-59': 30, '60-69': 35, '70-79': 40, '80-89': 45, '90-99': 50 },
  },
  {
    id: 'san-juan-bago',
    route: 'SAN JUAN BAGO',
    distanceKm: 5.0,
    distanceLabel: '5.0 km',
    fares: { provisional: 30, '50-59': 20, '60-69': 25, '70-79': 30, '80-89': 35, '90-99': 35 },
  },
  {
    id: 'san-juan-daan',
    route: 'SAN JUAN DAAN',
    distanceKm: 10.0,
    distanceLabel: '10.0 km',
    fares: { provisional: 40, '50-59': 40, '60-69': 45, '70-79': 50, '80-89': 55, '90-99': 60 },
  },
  {
    id: 'san-rafael',
    route: 'SAN RAFAEL',
    distanceKm: 4.5,
    distanceLabel: '4.5 km',
    fares: { provisional: 30, '50-59': 13, '60-69': 18, '70-79': 25, '80-89': 28, '90-99': 33 },
  },
  {
    id: 'san-ramon',
    route: 'SAN RAMON',
    distanceKm: 8.0,
    distanceLabel: '8.0 km',
    fares: { provisional: 35, '50-59': 20, '60-69': 25, '70-79': 30, '80-89': 35, '90-99': 40 },
  },
  {
    id: 'san-vicente',
    route: 'SAN VICENTE',
    distanceKm: 1.0,
    distanceLabel: '1.0 km',
    fares: { provisional: 16, '50-59': 9, '60-69': 10, '70-79': 16, '80-89': 21, '90-99': 26 },
  },
  {
    id: 'somagongsong',
    route: 'SOMAGONGSONG',
    distanceKm: 3.0,
    distanceLabel: '3.0 km',
    fares: { provisional: 20, '50-59': 10, '60-69': 15, '70-79': 20, '80-89': 25, '90-99': 30 },
  },
  {
    id: 'sta-remedios',
    route: 'STA. REMEDIOS',
    distanceKm: 2.5,
    distanceLabel: '2.5 km',
    fares: { provisional: 20, '50-59': 19, '60-69': 24, '70-79': 29, '80-89': 34, '90-99': 39 },
  },
  {
    id: 'sta-teresita',
    route: 'STA. TERESITA',
    distanceKm: 13.0,
    distanceLabel: '13.0 km',
    fares: { provisional: 50, '50-59': 25, '60-69': 45, '70-79': 50, '80-89': 55, '90-99': 60 },
  },
  {
    id: 'sigad',
    route: 'SIGAD',
    distanceKm: 6.0,
    distanceLabel: '6.0 km',
    fares: { provisional: 30, '50-59': 16, '60-69': 22, '70-79': 26, '80-89': 31, '90-99': 36 },
  },
  {
    id: 'taromata',
    route: 'TAROMATA',
    distanceKm: 10.5,
    distanceLabel: '10.5 km',
    fares: { provisional: 50, '50-59': 40, '60-69': 45, '70-79': 50, '80-89': 55, '90-99': 60 },
  },
  {
    id: 'terminal-pier',
    route: 'TERMINAL – PIER',
    distanceKm: 4.0,
    distanceLabel: '4.0 km',
    fares: { provisional: 20, '50-59': 15, '60-69': 17, '70-79': 22, '80-89': 27, '90-99': 32 },
  },
  {
    id: 'terminal-poblacion',
    route: 'TERMINAL – POBLACION',
    distanceKm: 2.5,
    distanceLabel: '2.5 km',
    fares: { provisional: 20, '50-59': 10, '60-69': 12, '70-79': 19, '80-89': 24, '90-99': 29 },
  },
];

export const ORDINANCE_RULES_SUMMARY = [
  '20% statutory discount applies to Students (RA 11314), Senior Citizens (RA 9994), and PWDs (RA 10754) presenting a valid ID.',
  'Pre-school students carried by a parent, relative, or companion ride free; if occupying a seat, the 20% student discount applies.',
  'Baggage up to 10 kilos (or space equivalent to 2 empty water containers) is free of charge; excess baggage has a corresponding fee.',
  'A Special Trip costs the equivalent of four (4) regular adult passengers.',
  'Applies to trips from Poblacion to Barangay and from Barangay back to Poblacion ("hale sa bongto pa-baryo o hale sa baryo pa-bongto").',
];

export const BULAN_OFFICIAL_HOTLINES = [
  { office: 'Bulan Municipal Police Station (PNP)', number: '09098127615', display: '0909-812-7615' },
  { office: 'Bulan Public Safety Office', number: '09104982400', display: '0910-498-2400' },
  { office: 'Journalist League of Bulan (JLB Volunteer Org)', number: '09109609786', display: '0910-960-9786' },
];

export function computeOrdinanceDiscountedFare(
  regularFare: number,
  discountPercent = 20
): number {
  const factor = Math.max(0, 1 - discountPercent / 100);
  // Round to nearest 0.50 PHP for practical tricycle fare handling
  return Math.round(regularFare * factor * 2) / 2;
}
