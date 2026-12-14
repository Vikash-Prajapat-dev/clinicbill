/** Amount in words for receipts, grouped the Indian way: crore, lakh, thousand, hundred. */
import { assertPaise } from "./money";

const EN_UNITS = [
  "Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
  "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const EN_TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

// Hindi has its own word for every number up to 99.
const HI = [
  "शून्य", "एक", "दो", "तीन", "चार", "पाँच", "छह", "सात", "आठ", "नौ",
  "दस", "ग्यारह", "बारह", "तेरह", "चौदह", "पंद्रह", "सोलह", "सत्रह", "अठारह", "उन्नीस",
  "बीस", "इक्कीस", "बाईस", "तेईस", "चौबीस", "पच्चीस", "छब्बीस", "सत्ताईस", "अट्ठाईस", "उनतीस",
  "तीस", "इकतीस", "बत्तीस", "तैंतीस", "चौंतीस", "पैंतीस", "छत्तीस", "सैंतीस", "अड़तीस", "उनतालीस",
  "चालीस", "इकतालीस", "बयालीस", "तैंतालीस", "चौवालीस", "पैंतालीस", "छियालीस", "सैंतालीस", "अड़तालीस", "उनचास",
  "पचास", "इक्यावन", "बावन", "तिरपन", "चौवन", "पचपन", "छप्पन", "सत्तावन", "अट्ठावन", "उनसठ",
  "साठ", "इकसठ", "बासठ", "तिरसठ", "चौंसठ", "पैंसठ", "छियासठ", "सड़सठ", "अड़सठ", "उनहत्तर",
  "सत्तर", "इकहत्तर", "बहत्तर", "तिहत्तर", "चौहत्तर", "पचहत्तर", "छिहत्तर", "सतहत्तर", "अठहत्तर", "उन्यासी",
  "अस्सी", "इक्यासी", "बयासी", "तिरासी", "चौरासी", "पचासी", "छियासी", "सत्तासी", "अट्ठासी", "नवासी",
  "नब्बे", "इक्यानवे", "बानवे", "तिरानवे", "चौरानवे", "पचानवे", "छियानवे", "सत्तानवे", "अट्ठानवे", "निन्यानवे",
];

type Words = { upTo99: (n: number) => string; hundred: string; thousand: string; lakh: string; crore: string };

const EN_WORDS: Words = {
  upTo99: (n) =>
    n < 20 ? EN_UNITS[n]! : [EN_TENS[Math.floor(n / 10)], n % 10 ? EN_UNITS[n % 10] : ""].filter(Boolean).join(" "),
  hundred: "Hundred",
  thousand: "Thousand",
  lakh: "Lakh",
  crore: "Crore",
};

const HI_WORDS: Words = { upTo99: (n) => HI[n]!, hundred: "सौ", thousand: "हज़ार", lakh: "लाख", crore: "करोड़" };

function spell(value: number, words: Words): string {
  if (value === 0) return words.upTo99(0);
  const parts: string[] = [];
  let rest = value;
  const groups = [
    [10_000_000, words.crore],
    [100_000, words.lakh],
    [1_000, words.thousand],
    [100, words.hundred],
  ] as const;
  for (const [size, name] of groups) {
    const count = Math.floor(rest / size);
    if (count > 0) parts.push(spell(count, words), name);
    rest %= size;
  }
  if (rest > 0) parts.push(words.upTo99(rest));
  return parts.join(" ");
}

export function amountInWords(paise: number, locale: "en" | "hi"): string {
  if (assertPaise(paise) < 0) throw new RangeError(`Amount in words needs a non-negative amount: ${paise}`);
  const paisePart = paise % 100;
  const rupees = (paise - paisePart) / 100;

  if (locale === "hi") {
    const unit = rupees === 1 ? "रुपया" : "रुपये";
    const tail = paisePart ? ` और ${HI[paisePart]} पैसे` : "";
    return `${spell(rupees, HI_WORDS)} ${unit}${tail} मात्र`;
  }
  const tail = paisePart ? ` and ${spell(paisePart, EN_WORDS)} Paise` : "";
  return `Rupees ${spell(rupees, EN_WORDS)}${tail} Only`;
}
