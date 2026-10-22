import { Activity, Bone, Bug, Droplets, Ear, Footprints, HeartPulse, Sparkles, Stethoscope, Target, Utensils, type LucideIcon } from "lucide-react";

/**
 * Plain-language, one-line descriptions of the 11 conditions Model A predicts
 * (keys are the canonical English class names from ai-service). General
 * background for owners, never a statement about their pet.
 */
type Lang = "en" | "si" | "ta";
const INFO: Record<string, { icon: LucideIcon; text: Record<Lang, string> }> = {
  "Skin Irritations": {
    icon: Sparkles,
    text: {
      en: "Itchy, red or sore skin, often from allergies, fleas or an infection.",
      si: "කැසීම, රතු වූ හෝ වේදනාකාරී සම; බොහෝ විට අසාත්මිකතා, මැක්කන් හෝ ආසාදනයක් නිසා.",
      ta: "அரிப்பு, சிவந்த அல்லது புண்ணான தோல்; பெரும்பாலும் ஒவ்வாமை, உண்ணி அல்லது தொற்றால்.",
    },
  },
  "Digestive Issues": {
    icon: Utensils,
    text: {
      en: "An upset stomach or gut, such as vomiting, diarrhoea or not eating.",
      si: "වමනය, පාචනය හෝ ආහාර නොගැනීම වැනි ආමාශ හෝ බඩවැල් අපහසුතා.",
      ta: "வாந்தி, வயிற்றுப்போக்கு அல்லது சாப்பிடாமை போன்ற வயிறு அல்லது குடல் கோளாறு.",
    },
  },
  Parasites: {
    icon: Bug,
    text: {
      en: "Worms, fleas, ticks or mites living on or inside the pet.",
      si: "සුරතලාගේ ශරීරය මත හෝ ඇතුළත ජීවත් වන පණුවන්, මැක්කන්, කිනිතුල්ලන් හෝ මයිටාවන්.",
      ta: "செல்லப்பிராணியின் மேல் அல்லது உள்ளே வாழும் புழுக்கள், உண்ணிகள், பேன்கள் அல்லது சிற்றுண்ணிகள்.",
    },
  },
  "Ear Infections": {
    icon: Ear,
    text: {
      en: "Inflammation inside the ear, often with scratching, head shaking or a smell.",
      si: "කන ඇතුළත ප්‍රදාහය; බොහෝ විට කැසීම, හිස සෙලවීම හෝ ගන්ධයක් සමඟ.",
      ta: "காதுக்குள் அழற்சி; பெரும்பாலும் சொறிதல், தலை ஆட்டுதல் அல்லது துர்நாற்றத்துடன்.",
    },
  },
  "Mobility Problems": {
    icon: Footprints,
    text: {
      en: "Pain or stiffness in joints or muscles that makes walking harder.",
      si: "ඇවිදීම අපහසු කරන සන්ධි හෝ මාංශ පේශිවල වේදනාව හෝ තද ගතිය.",
      ta: "நடப்பதைக் கடினமாக்கும் மூட்டு அல்லது தசை வலி அல்லது விறைப்பு.",
    },
  },
  "Chronic Kidney Disease": {
    icon: Droplets,
    text: {
      en: "The kidneys slowly lose their ability to filter waste, often with more thirst.",
      si: "වකුගඩු ක්‍රමයෙන් අපද්‍රව්‍ය පෙරීමේ හැකියාව අහිමි කරයි; බොහෝ විට පිපාසය වැඩි වේ.",
      ta: "சிறுநீரகங்கள் கழிவுகளை வடிகட்டும் திறனை மெல்ல இழக்கின்றன; பெரும்பாலும் தாகம் அதிகரிக்கும்.",
    },
  },
  "Diabetes Mellitus": {
    icon: Activity,
    text: {
      en: "The body can't control blood sugar well, often with more thirst and urination.",
      si: "ශරීරයට රුධිර සීනි මනාව පාලනය කළ නොහැක; බොහෝ විට පිපාසය සහ මුත්‍රා කිරීම වැඩි වේ.",
      ta: "உடலால் இரத்தச் சர்க்கரையைச் சரியாகக் கட்டுப்படுத்த முடியாது; பெரும்பாலும் தாகமும் சிறுநீரும் அதிகரிக்கும்.",
    },
  },
  "Heart Disease": {
    icon: HeartPulse,
    text: {
      en: "The heart isn't pumping well, which can cause coughing, tiredness or hard breathing.",
      si: "හෘදය හොඳින් පොම්ප නොකරයි; කැස්ස, වෙහෙස හෝ හුස්ම ගැනීමේ අපහසුතාව ඇති විය හැක.",
      ta: "இதயம் சரியாக இரத்தத்தை உந்தவில்லை; இருமல், சோர்வு அல்லது மூச்சுத்திணறல் ஏற்படலாம்.",
    },
  },
  "Liver Disease": {
    icon: Stethoscope,
    text: {
      en: "The liver isn't working properly, sometimes with yellow gums or eyes.",
      si: "අක්මාව නිසි ලෙස ක්‍රියා නොකරයි; සමහර විට විදුරුමස් හෝ ඇස් කහ පැහැ වේ.",
      ta: "கல்லீரல் சரியாக இயங்கவில்லை; சில நேரம் ஈறுகள் அல்லது கண்கள் மஞ்சளாகும்.",
    },
  },
  Pancreatitis: {
    icon: Target,
    text: {
      en: "Inflammation of the pancreas, which can cause vomiting, loss of appetite and stomach pain.",
      si: "අග්න්‍යාශයේ ප්‍රදාහය; වමනය, ආහාර රුචිය නැතිවීම සහ උදර වේදනාව ඇති කළ හැක.",
      ta: "கணையத்தின் அழற்சி; வாந்தி, பசியின்மை மற்றும் வயிற்று வலியை ஏற்படுத்தலாம்.",
    },
  },
  Cancer: {
    icon: Bone,
    text: {
      en: "An abnormal growth of cells, sometimes felt as a lump or causing weight loss.",
      si: "සෛලවල අසාමාන්‍ය වර්ධනයක්; සමහර විට ගැටිත්තක් ලෙස දැනේ හෝ බර අඩු කරයි.",
      ta: "செல்களின் அசாதாரண வளர்ச்சி; சில நேரம் கட்டியாக உணரப்படும் அல்லது எடை குறையும்.",
    },
  },
};

export function conditionInfo(name: string | undefined, lang: string): { icon: LucideIcon; text: string } | null {
  const entry = name ? INFO[name] : undefined;
  if (!entry) return null;
  return { icon: entry.icon, text: entry.text[(lang === "si" || lang === "ta" ? lang : "en") as Lang] };
}
