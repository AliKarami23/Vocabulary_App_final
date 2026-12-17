import type { VocabularyCollection } from './types';

const BASE_TIME = '2026-01-01T00:00:00.000Z';

export const SEED_COLLECTIONS: VocabularyCollection[] = [
  {
    id: 'all',
    titleEn: 'Complete American English Lexicon',
    titleFa: 'گنجینه کامل لغات انگلیسی آمریکایی',
    descriptionEn: 'Unified offline vocabulary bank with 10,500+ high-frequency American English words and Persian meanings.',
    descriptionFa: 'بانک یکپارچه و کاملاً آفلاین شامل بیش از ۱۰٬۵۰۰ واژه پرکاربرد انگلیسی آمریکایی با ترجمه فارسی و تلفظ IPA.',
    categoryType: 'predefined',
    tags: ['all', 'offline', 'en-us'],
    iconKey: 'layers',
    accentColor: '#38BDF8',
    createdAt: BASE_TIME,
    updatedAt: BASE_TIME,
  },
];
