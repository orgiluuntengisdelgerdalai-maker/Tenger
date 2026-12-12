const CYRILLIC_TO_LATIN_MAP: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'ye',
  ё: 'yo',
  ж: 'j',
  з: 'z',
  и: 'i',
  й: 'i',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  ө: 'u',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ү: 'u',
  ф: 'f',
  х: 'kh',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'sh',
  ъ: '',
  ы: 'y',
  ь: 'i',
  э: 'e',
  ю: 'yu',
  я: 'ya',
};

function normalizeBase(str: string): string {
  return str
    .toLowerCase()
    .replace(/[-_·.,/\\()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeLatinFuzzy(str: string): string {
  return normalizeBase(str)
    .replace(/ö/g, 'u')
    .replace(/ü/g, 'u')
    .replace(/kh/g, 'h')
    .replace(/ts/g, 'c')
    .replace(/sh/g, 's')
    .replace(/ch/g, 'c')
    .replace(/zh/g, 'j')
    .replace(/ye/g, 'e')
    .replace(/yo/g, 'o')
    .replace(/yu/g, 'u')
    .replace(/ya/g, 'a')
    .replace(/oo/g, 'o')
    .replace(/uu/g, 'u')
    .replace(/aa/g, 'a')
    .replace(/ee/g, 'e')
    .replace(/ii/g, 'i')
    .replace(/y/g, 'i');
}

export function cyrillicToLatin(text: string): string {
  const lower = text.toLowerCase();
  let out = '';
  for (let i = 0; i < lower.length; i++) {
    const ch = lower[i];
    out += CYRILLIC_TO_LATIN_MAP[ch] ?? ch;
  }
  return normalizeBase(out);
}

/**
 * Matches Mongolian Cyrillic or Latin transliterated user queries against location fields.
 * Supports queries like "арвайхээр", "arvaikheer", "arvaiheer", "uvurkhangai", "ovorkhangai", "bayan olgii".
 */
export function matchesMongolianQuery(
  rawQuery: string,
  ...fields: Array<string | undefined>
): boolean {
  const qNorm = normalizeBase(rawQuery);
  if (!qNorm) return true;

  const qLat = cyrillicToLatin(qNorm);
  const qFuzzy = normalizeLatinFuzzy(qLat);
  const tokens = qNorm.split(' ').filter(Boolean);

  const combinedDirect = fields.filter(Boolean).map((f) => normalizeBase(f!)).join(' ');
  const combinedLat = fields.filter(Boolean).map((f) => cyrillicToLatin(f!)).join(' ');
  const combinedFuzzy = normalizeLatinFuzzy(combinedLat);

  if (combinedDirect.includes(qNorm) || combinedLat.includes(qLat) || combinedFuzzy.includes(qFuzzy)) {
    return true;
  }

  // Multi-word token matching (e.g. "uvs tes" or "хөвсгөл цагааннуур")
  if (tokens.length > 1) {
    return tokens.every((tok) => {
      const tLat = cyrillicToLatin(tok);
      const tFuzzy = normalizeLatinFuzzy(tLat);
      return (
        combinedDirect.includes(tok) ||
        combinedLat.includes(tLat) ||
        combinedFuzzy.includes(tFuzzy)
      );
    });
  }

  return false;
}
