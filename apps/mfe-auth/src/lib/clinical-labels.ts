import type { AppLanguage } from "./language";

/**
 * Human-readable, translated labels for the machine values the assessment
 * pipeline stores (symptom ids like "stiff-gait", vital enums like "none",
 * model factors like { field: "duration", value: "1" }).
 *
 * Shared by the owner's result page and the vet's patient record, which used
 * to show the raw ids ("stiff-gait", "symptom: stiff-gait", "duration: 1").
 * The symptom ids must match the symptom-form ids (and so the model's
 * checklist tokens and the Neo4j Symptom names — see CLAUDE.md).
 */

type Tri = [en: string, si: string, ta: string];

function pick(lang: AppLanguage, [en, si, ta]: Tri) {
  return lang === "si" ? si : lang === "ta" ? ta : en;
}

const SYMPTOMS: Record<string, Tri> = {
  lethargy: ["Lethargy", "අලසභාවය", "சோர்வு"],
  coughing: ["Coughing", "කැස්ස", "இருமல்"],
  fever: ["Fever", "ජ්වරය", "காய்ச்சல்"],
  "reduced-activity": ["Reduced activity", "ක්‍රියාකාරීත්වය අඩුවීම", "செயல்பாடு குறைவு"],
  "stiff-gait": ["Stiff gait", "ඇවිදීමේ අපහසුතාව", "நடையின் தடை"],
  "loss-of-appetite": ["Loss of appetite", "ආහාර රුචිය අඩුවීම", "பசியின்மை"],
  "skin-irritation": ["Skin irritation", "සමේ කැසීම", "தோல் எரிச்சல்"],
  "ear-scratching": ["Ear scratching", "කන් කැසීම", "காது சொறிதல்"],
  "head-shaking": ["Head shaking", "හිස සෙලවීම", "தலை ஆட்டுதல்"],
  "breathing-difficulty": ["Breathing difficulty", "හුස්ම ගැනීමේ අපහසුතාව", "மூச்சுத்திணறல்"],
  "pale-gums": ["Pale gums", "සුදුමැලි විදුරුමස්", "வெளிறிய ஈறுகள்"],
  "weight-loss": ["Weight loss", "බර අඩුවීම", "எடை இழப்பு"],
  "swollen-abdomen": ["Swollen abdomen", "ඉදිමුණු උදරය", "வீங்கிய வயிறு"],
  "lump-swelling": ["Lump or swelling", "ගැටිත්තක් / ඉදිමීමක්", "கட்டி / வீக்கம்"],
  "yellow-gums": ["Yellow gums or eyes", "කහ පැහැති විදුරුමස්/ඇස්", "மஞ்சள் ஈறுகள்/கண்கள்"],
  fainting: ["Fainting / collapse", "සිහිසුන් වීම", "மயக்கம்"],
};

const FIELDS: Record<string, Tri> = {
  appetite: ["Appetite", "ආහාර රුචිය", "பசி"],
  water_intake: ["Water intake", "ජල පානය", "நீர் அருந்துதல்"],
  activity: ["Activity", "ක්‍රියාකාරීත්වය", "செயல்பாடு"],
  urination: ["Urination", "මුත්‍රා කිරීම", "சிறுநீர் கழித்தல்"],
  vomiting: ["Vomiting", "වමනය", "வாந்தி"],
  diarrhea: ["Diarrhoea", "පාචනය", "வயிற்றுப்போக்கு"],
};

const VALUES: Record<string, Tri> = {
  normal: ["Normal", "සාමාන්‍ය", "இயல்பு"],
  none: ["None", "නැත", "இல்லை"],
  reduced: ["Reduced", "අඩුයි", "குறைவு"],
  increased: ["Increased", "වැඩියි", "அதிகம்"],
  lethargic: ["Lethargic", "අලසයි", "சோர்வு"],
  once: ["Once", "වරක්", "ஒருமுறை"],
  multiple: ["Several times", "කිහිප වතාවක්", "பலமுறை"],
  persistent: ["Persistent", "අඛණ්ඩව", "தொடர்ச்சியாக"],
  mild: ["Mild", "සුළු", "இலகு"],
  moderate: ["Moderate", "මධ්‍යම", "மிதம்"],
  severe: ["Severe", "දැඩි", "கடுமை"],
};

/** "stiff-gait" → "Stiff gait" (translated); unknown ids are tidied, not shown raw. */
export function symptomLabel(symptom: string, lang: AppLanguage): string {
  const known = SYMPTOMS[symptom.trim().toLowerCase()];
  if (known) return pick(lang, known);
  const tidy = symptom.replace(/[-_]+/g, " ").trim();
  return tidy.charAt(0).toUpperCase() + tidy.slice(1);
}

/** A vital field key ("water_intake", "vomiting", ...) as a readable name. */
export function vitalFieldLabel(field: string, lang: AppLanguage): string {
  const known = FIELDS[field];
  return known ? pick(lang, known) : field;
}

/** A stored vital value ("none", "lethargic", ...) as a readable word. */
export function vitalValueLabel(value: string | undefined | null, lang: AppLanguage): string {
  if (!value) return "-";
  const known = VALUES[value.toLowerCase()];
  return known ? pick(lang, known) : value;
}

/** A model factor as a phrase, e.g. { field: "duration", value: "1" } → "Reported for 1 day". */
export function factorLabel(
  f: { feature: string; field?: string | null; value?: string | null },
  lang: AppLanguage,
): string {
  const field = f.field || "";
  const value = f.value || "";
  if (field === "symptom") return symptomLabel(value, lang);
  if (field === "breed") return value;
  if (field === "notes") return pick(lang, ["Owner's notes", "හිමිකරුගේ සටහන්", "உரிமையாளரின் குறிப்புகள்"]);
  if (field === "duration") {
    const n = Number(value);
    return lang === "si" ? `දින ${value}ක් තිස්සේ` : lang === "ta" ? `${value} நாட்களாக` : `Reported for ${value} ${n === 1 ? "day" : "days"}`;
  }
  if (field === "body_condition") {
    return value === "underweight"
      ? pick(lang, ["Body condition: underweight", "ශරීර තත්ත්වය: අඩු බර", "உடல் நிலை: குறைந்த எடை"])
      : pick(lang, ["Body condition: overweight", "ශරීර තත්ත්වය: අධික බර", "உடல் நிலை: அதிக எடை"]);
  }
  // "Appetite: none" would read as "no appetite problem" — say what it means.
  if (field === "appetite" && value === "none") {
    return pick(lang, ["Appetite: refusing food", "ආහාර රුචිය: කෑම ප්‍රතික්ෂේප කරයි", "பசி: உணவை மறுக்கிறது"]);
  }
  const fieldName = FIELDS[field];
  if (!fieldName) return f.feature;
  return `${pick(lang, fieldName)}: ${vitalValueLabel(value, lang).toLowerCase()}`;
}
