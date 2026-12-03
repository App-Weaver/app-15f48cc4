export type ParsedLine = {
  line: number;
  raw: string;
  quantity: number;
  name: string;
  setCode: string;
  number: string;
  setTotal: string | null;
};

export type ParseError = { line: number; raw: string; error: string };

// "6 Grubbin [PBL] 002/084" or "1 Armarouge - 012/084 [PBL] 012/084"
const LINE_RE = /^(\d{1,3})x?\s+(.+?)\s+\[([A-Za-z0-9.\-]{1,12})\]\s+([A-Za-z0-9\-]{1,12})(?:\s*\/\s*([A-Za-z0-9\-]{1,12}))?$/;

export const MAX_IMPORT_LINES = 300;

/** Parses TCGPlayer "count Name [SET] number/total" export text. */
export function parseTcgplayerText(text: string): { lines: ParsedLine[]; errors: ParseError[] } {
  const lines: ParsedLine[] = [];
  const errors: ParseError[] = [];
  text
    .split(/\r?\n/)
    .map((raw, i) => ({ raw: raw.trim(), line: i + 1 }))
    .filter((l) => l.raw && !/^total\b/i.test(l.raw))
    .slice(0, MAX_IMPORT_LINES)
    .forEach(({ raw, line }) => {
      const m = LINE_RE.exec(raw);
      if (!m) {
        errors.push({ line, raw, error: "Not in “count Name [SET] number/total” format" });
        return;
      }
      const quantity = Number(m[1]);
      if (quantity < 1) {
        errors.push({ line, raw, error: "Count must be at least 1" });
        return;
      }
      const name = m[2].replace(/\s+-\s+[A-Za-z0-9\-]+(?:\s*\/\s*[A-Za-z0-9\-]+)?$/, "").trim();
      lines.push({ line, raw, quantity, name, setCode: m[3].toUpperCase(), number: m[4], setTotal: m[5] ?? null });
    });
  return { lines, errors };
}

/** "002" == "2", "TG01" == "tg1". */
export function sameCardNumber(a: string, b: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/(^|[a-z\-])0+(?=\d)/g, "$1");
  return norm(a) === norm(b);
}

export function normalizeName(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
