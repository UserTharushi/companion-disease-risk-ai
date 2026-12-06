/**
 * Trilingual notification copy for clinic-service, plus the recipient's
 * language lookup.
 *
 * The monitoring agent in agent-service already writes notifications in the
 * owner's own language; these four were the exception, so a Sinhala-speaking
 * owner got an English push telling them their appointment was cancelled.
 * This mirrors that agent's approach: ask auth-service for the recipient's
 * preferred language, cache it briefly, and fall back to English.
 *
 * NOTE: message wording is mirrored from agent-service app/core/i18n.py in
 * spirit — keep the tone consistent if either side changes.
 */

const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL || "http://localhost:4001";
const SERVICE_KEY = process.env.SERVICE_KEY || "internal-dev-key";

export type NotifyLanguage = "en" | "si" | "ta";

type Copy = { title: string; body: string };
type Entry = Record<NotifyLanguage, Copy>;

/** {pet} is substituted where a pet name is known; otherwise the neutral form is used. */
const MESSAGES: Record<string, Entry> = {
  vet_time_off_alert: {
    en: { title: "Vet time off: {item}", body: "{n} booked visit(s) fall on these days. The owners have been told to choose another time." },
    si: { title: "පශු වෛද්‍ය නිවාඩුව: {item}", body: "මෙම දිනවල වෙන් කළ හමුවීම් {n}ක් ඇත. වෙනත් වේලාවක් තෝරා ගන්නා ලෙස හිමිකරුවන්ට දන්වා ඇත." },
    ta: { title: "மருத்துவர் விடுப்பு: {item}", body: "இந்த நாட்களில் {n} பதிவு செய்யப்பட்ட வருகை(கள்) உள்ளன. வேறு நேரத்தைத் தேர்ந்தெடுக்குமாறு உரிமையாளர்களுக்குத் தெரிவிக்கப்பட்டுள்ளது." },
  },
  admin_overdue_slips: {
    en: { title: "Payment slips waiting over a day", body: "{item} payment slip(s) have waited more than 24 hours to be checked. Open Shop → Orders." },
    si: { title: "දිනකට වැඩි කාලයක් රැඳී ඇති ගෙවීම් පත්‍රිකා", body: "ගෙවීම් පත්‍රිකා {item}ක් පැය 24කට වඩා පරීක්ෂා කිරීමට රැඳී ඇත. සාප්පුව → ඇණවුම් විවෘත කරන්න." },
    ta: { title: "ஒரு நாளுக்கு மேல் காத்திருக்கும் கட்டணச் சீட்டுகள்", body: "{item} கட்டணச் சீட்டு(கள்) 24 மணி நேரத்துக்கு மேல் சரிபார்க்கக் காத்திருக்கின்றன. கடை → ஆர்டர்கள் பகுதியைத் திறக்கவும்." },
  },
  shop_stock_low: {
    en: { title: "Low stock: {item}", body: "Only a few are left in the shop. Add stock from Shop → Items." },
    si: { title: "තොගය අඩුයි: {item}", body: "සාප්පුවේ ඉතිරිව ඇත්තේ ස්වල්පයක් පමණි. සාප්පුව → භාණ්ඩ වෙතින් තොගය එක් කරන්න." },
    ta: { title: "இருப்பு குறைவு: {item}", body: "கடையில் சில மட்டுமே உள்ளன. கடை → பொருட்கள் பகுதியில் இருப்பைச் சேர்க்கவும்." },
  },
  shop_stock_out: {
    en: { title: "Out of stock: {item}", body: "Owners can't order it until you add stock in Shop → Items." },
    si: { title: "තොගය අවසන්: {item}", body: "ඔබ සාප්පුව → භාණ්ඩ තුළ තොගය එක් කරන තුරු හිමිකරුවන්ට එය ඇණවුම් කළ නොහැක." },
    ta: { title: "இருப்பு தீர்ந்தது: {item}", body: "கடை → பொருட்கள் பகுதியில் இருப்பைச் சேர்க்கும் வரை உரிமையாளர்கள் இதை ஆர்டர் செய்ய முடியாது." },
  },
  shop_vet_recommendation: {
    en: { title: "Your vet recommended an item for {pet}", body: "Open {pet}'s profile to see what your vet suggested and add it to your cart." },
    si: { title: "ඔබගේ පශු වෛද්‍යවරයා {pet} සඳහා භාණ්ඩයක් නිර්දේශ කළා", body: "ඔබගේ පශු වෛද්‍යවරයා යෝජනා කළ දේ බැලීමට සහ කරත්තයට එක් කිරීමට {pet}ගේ පැතිකඩ විවෘත කරන්න." },
    ta: { title: "உங்கள் கால்நடை மருத்துவர் {pet}-க்கு ஒரு பொருளைப் பரிந்துரைத்தார்", body: "மருத்துவர் பரிந்துரைத்ததைப் பார்த்து கூடையில் சேர்க்க {pet}-இன் சுயவிவரத்தைத் திறக்கவும்." },
  },
  shop_order_confirmed: {
    en: { title: "Order confirmed", body: "Thank you! Your card payment was received and order {order} is confirmed. We'll let you know when it's on its way." },
    si: { title: "ඇණවුම තහවුරුයි", body: "ස්තූතියි! ඔබගේ කාඩ්පත් ගෙවීම ලැබුණු අතර ඇණවුම {order} තහවුරුයි. එය පිටත් වූ විට අපි දන්වන්නෙමු." },
    ta: { title: "ஆர்டர் உறுதிசெய்யப்பட்டது", body: "நன்றி! உங்கள் அட்டைக் கட்டணம் பெறப்பட்டது, ஆர்டர் {order} உறுதிசெய்யப்பட்டது. அது அனுப்பப்பட்டதும் தெரிவிப்போம்." },
  },
  shop_order_received_slip: {
    en: { title: "Order received", body: "We've received order {order} and your deposit receipt. We'll confirm once the payment shows in our account." },
    si: { title: "ඇණවුම ලැබුණි", body: "ඇණවුම {order} සහ ඔබගේ තැන්පතු රිසිට්පත ලැබුණි. ගෙවීම අපගේ ගිණුමේ පෙන්වූ පසු අපි තහවුරු කරන්නෙමු." },
    ta: { title: "ஆர்டர் பெறப்பட்டது", body: "ஆர்டர் {order}-ஐயும் உங்கள் வைப்பு ரசீதையும் பெற்றோம். கட்டணம் எங்கள் கணக்கில் தெரிந்ததும் உறுதிப்படுத்துவோம்." },
  },
  shop_order_received_pay: {
    en: { title: "Order received — payment needed", body: "We've received order {order}. Please make the bank deposit and upload the receipt from My orders." },
    si: { title: "ඇණවුම ලැබුණි — ගෙවීම අවශ්‍යයි", body: "ඇණවුම {order} ලැබුණි. කරුණාකර බැංකු තැන්පතුව කර මගේ ඇණවුම් තුළින් රිසිට්පත උඩුගත කරන්න." },
    ta: { title: "ஆர்டர் பெறப்பட்டது — கட்டணம் தேவை", body: "ஆர்டர் {order}-ஐப் பெற்றோம். வங்கி வைப்பைச் செய்து என் ஆர்டர்களிலிருந்து ரசீதைப் பதிவேற்றவும்." },
  },
  shop_payment_confirmed: {
    en: { title: "Payment received", body: "We've confirmed your payment for order {order}. We'll pack it next." },
    si: { title: "ගෙවීම ලැබුණි", body: "ඇණවුම {order} සඳහා ඔබගේ ගෙවීම තහවුරු කළෙමු. ඊළඟට අපි එය ඇසුරුම් කරන්නෙමු." },
    ta: { title: "கட்டணம் பெறப்பட்டது", body: "ஆர்டர் {order}-க்கான உங்கள் கட்டணத்தை உறுதிப்படுத்தினோம். அடுத்து அதைப் பொதி செய்வோம்." },
  },
  shop_payment_rejected: {
    en: { title: "Please check your payment", body: "We couldn't accept the deposit slip for order {order}. Open your orders to see why and send it again." },
    si: { title: "කරුණාකර ඔබගේ ගෙවීම පරීක්ෂා කරන්න", body: "ඇණවුම {order} සඳහා තැන්පතු පත්‍රිකාව පිළිගත නොහැකි විය. හේතුව බලා නැවත යැවීමට ඔබගේ ඇණවුම් විවෘත කරන්න." },
    ta: { title: "உங்கள் கட்டணத்தைச் சரிபார்க்கவும்", body: "ஆர்டர் {order}-க்கான வைப்புச் சீட்டை ஏற்க முடியவில்லை. காரணத்தைப் பார்த்து மீண்டும் அனுப்ப உங்கள் ஆர்டர்களைத் திறக்கவும்." },
  },
  shop_order_shipped: {
    en: { title: "Your order is on its way", body: "Order {order} has been sent for delivery." },
    si: { title: "ඔබගේ ඇණවුම පැමිණෙමින් පවතී", body: "ඇණවුම {order} බෙදාහැරීම සඳහා යවා ඇත." },
    ta: { title: "உங்கள் ஆர்டர் வந்துகொண்டிருக்கிறது", body: "ஆர்டர் {order} விநியோகத்திற்கு அனுப்பப்பட்டது." },
  },
  shop_order_delivered: {
    en: { title: "Order delivered", body: "Order {order} has been delivered. We hope your pet enjoys it!" },
    si: { title: "ඇණවුම භාර දෙන ලදී", body: "ඇණවුම {order} භාර දී ඇත. ඔබගේ සුරතලා එයට කැමති වේ යැයි බලාපොරොත්තු වෙමු!" },
    ta: { title: "ஆர்டர் வழங்கப்பட்டது", body: "ஆர்டர் {order} வழங்கப்பட்டது. உங்கள் செல்லப்பிராணி அதை விரும்பும் என நம்புகிறோம்!" },
  },
  shop_order_cancelled: {
    en: { title: "Order cancelled", body: "Order {order} was cancelled by the shop. Open your orders for details." },
    si: { title: "ඇණවුම අවලංගු කරන ලදී", body: "ඇණවුම {order} සාප්පුව විසින් අවලංගු කරන ලදී. විස්තර සඳහා ඔබගේ ඇණවුම් විවෘත කරන්න." },
    ta: { title: "ஆர்டர் ரத்து செய்யப்பட்டது", body: "ஆர்டர் {order} கடையால் ரத்து செய்யப்பட்டது. விவரங்களுக்கு உங்கள் ஆர்டர்களைத் திறக்கவும்." },
  },
  shop_order_expired: {
    en: { title: "Order cancelled — no payment received", body: "Order {order} was cancelled because no deposit slip arrived in time. You can order again any time." },
    si: { title: "ඇණවුම අවලංගුයි — ගෙවීමක් නොලැබුණි", body: "නියමිත කාලය තුළ තැන්පතු පත්‍රිකාවක් නොලැබුණු බැවින් ඇණවුම {order} අවලංගු කරන ලදී. ඕනෑම වේලාවක නැවත ඇණවුම් කළ හැක." },
    ta: { title: "ஆர்டர் ரத்து — கட்டணம் பெறப்படவில்லை", body: "நேரத்திற்குள் வைப்புச் சீட்டு வராததால் ஆர்டர் {order} ரத்து செய்யப்பட்டது. எப்போது வேண்டுமானாலும் மீண்டும் ஆர்டர் செய்யலாம்." },
  },
  appointment_cancelled: {
    en: {
      title: "Appointment cancelled",
      body: "Your veterinary appointment has been cancelled by the clinic. Please book another time slot.",
    },
    si: {
      title: "හමුවීම අවලංගු කර ඇත",
      body: "ඔබේ පශු වෛද්‍ය හමුවීම සායනය විසින් අවලංගු කර ඇත. කරුණාකර වෙනත් වේලාවක් වෙන් කරන්න.",
    },
    ta: {
      title: "சந்திப்பு ரத்து செய்யப்பட்டது",
      body: "உங்கள் கால்நடை மருத்துவ சந்திப்பு கிளினிக்கால் ரத்து செய்யப்பட்டது. வேறு நேரத்தைப் பதிவு செய்யவும்.",
    },
  },
  appointment_rescheduled: {
    en: {
      title: "Appointment rescheduled",
      body: "Your veterinary appointment has been moved by the clinic. Please check the new time in your appointments.",
    },
    si: {
      title: "හමුවීම නැවත සකසා ඇත",
      body: "ඔබේ පශු වෛද්‍ය හමුවීම සායනය විසින් වෙනස් කර ඇත. කරුණාකර ඔබේ හමුවීම් තුළ නව වේලාව පරීක්ෂා කරන්න.",
    },
    ta: {
      title: "சந்திப்பு மாற்றியமைக்கப்பட்டது",
      body: "உங்கள் கால்நடை மருத்துவ சந்திப்பு கிளினிக்கால் மாற்றப்பட்டது. உங்கள் சந்திப்புகளில் புதிய நேரத்தைச் சரிபார்க்கவும்.",
    },
  },
  inquiry_replied: {
    en: {
      title: "A veterinarian replied to your question",
      body: "Your question about {pet} has been answered. Open Inquiries to read the reply.",
    },
    si: {
      title: "පශු වෛද්‍යවරයෙක් ඔබේ ප්‍රශ්නයට පිළිතුරු දී ඇත",
      body: "{pet} පිළිබඳ ඔබේ ප්‍රශ්නයට පිළිතුරු ලැබී ඇත. පිළිතුර කියවීමට විමසීම් විවෘත කරන්න.",
    },
    ta: {
      title: "கால்நடை மருத்துவர் உங்கள் கேள்விக்கு பதிலளித்துள்ளார்",
      body: "{pet} பற்றிய உங்கள் கேள்விக்கு பதில் அளிக்கப்பட்டுள்ளது. பதிலைப் படிக்க விசாரணைகளைத் திறக்கவும்.",
    },
  },
  inquiry_replied_generic: {
    en: { title: "A veterinarian replied to your question", body: "Your question has been answered. Open Inquiries to read the reply." },
    si: { title: "පශු වෛද්‍යවරයෙක් ඔබේ ප්‍රශ්නයට පිළිතුරු දී ඇත", body: "ඔබේ ප්‍රශ්නයට පිළිතුරු ලැබී ඇත. පිළිතුර කියවීමට විමසීම් විවෘත කරන්න." },
    ta: { title: "கால்நடை மருத்துவர் உங்கள் கேள்விக்கு பதிலளித்துள்ளார்", body: "உங்கள் கேள்விக்கு பதில் அளிக்கப்பட்டுள்ளது. பதிலைப் படிக்க விசாரணைகளைத் திறக்கவும்." },
  },
  inquiry_message: {
    en: { title: "New message about a patient", body: "An owner sent a message about {pet}." },
    si: { title: "රෝගියෙකු පිළිබඳ නව පණිවිඩයක්", body: "හිමිකරුවෙක් {pet} පිළිබඳ පණිවිඩයක් එවා ඇත." },
    ta: { title: "நோயாளி பற்றிய புதிய செய்தி", body: "உரிமையாளர் {pet} பற்றி ஒரு செய்தியை அனுப்பியுள்ளார்." },
  },
  inquiry_message_generic: {
    en: { title: "New message about a patient", body: "An owner sent a message about their pet." },
    si: { title: "රෝගියෙකු පිළිබඳ නව පණිවිඩයක්", body: "හිමිකරුවෙක් ඔවුන්ගේ සුරතලා පිළිබඳ පණිවිඩයක් එවා ඇත." },
    ta: { title: "நோயாளி பற்றிய புதிய செய்தி", body: "உரிமையாளர் தனது செல்லப்பிராணி பற்றி ஒரு செய்தியை அனுப்பியுள்ளார்." },
  },
  // Pet-boarding listings a vet submitted for their clinic. {place} = listing name.
  boarding_approved: {
    en: { title: "Boarding listing approved", body: "{place} is now visible to pet owners under Pet stays." },
    si: { title: "නවාතැන් ලැයිස්තුව අනුමත විය", body: "{place} දැන් සුරතල් සත්ව හිමිකරුවන්ට සුරතල් නවාතැන් යටතේ පෙනේ." },
    ta: { title: "தங்குமிடப் பட்டியல் அங்கீகரிக்கப்பட்டது", body: "{place} இப்போது செல்லப்பிராணி தங்குமிடங்கள் பகுதியில் உரிமையாளர்களுக்குத் தெரியும்." },
  },
  boarding_rejected: {
    en: { title: "Boarding listing not approved", body: "{place} was not approved. Open your profile to see the reason and update it." },
    si: { title: "නවාතැන් ලැයිස්තුව අනුමත නොවීය", body: "{place} අනුමත නොවීය. හේතුව බලා යාවත්කාලීන කිරීමට ඔබේ පැතිකඩ විවෘත කරන්න." },
    ta: { title: "தங்குமிடப் பட்டியல் அங்கீகரிக்கப்படவில்லை", body: "{place} அங்கீகரிக்கப்படவில்லை. காரணத்தைப் பார்த்துப் புதுப்பிக்க உங்கள் சுயவிவரத்தைத் திறக்கவும்." },
  },
};

/** `name` fills the message's single placeholder: {pet} or {place}. */
const REASON_LABEL: Record<NotifyLanguage, string> = { en: "Message from the vet", si: "පශු වෛද්‍යවරයාගේ පණිවිඩය", ta: "மருத்துவரின் செய்தி" };

/** "Message from the vet: …", in the recipient's language. */
export function reasonLine(language: string, reason: string): string {
  const lang = (["en", "si", "ta"].includes(language) ? language : "en") as NotifyLanguage;
  return `${REASON_LABEL[lang]}: ${reason}`;
}

export function notifyCopy(key: string, language: string, name?: string): Copy {
  const lang = (["en", "si", "ta"].includes(language) ? language : "en") as NotifyLanguage;
  const entry = MESSAGES[key] ?? MESSAGES.inquiry_message_generic;
  const copy = entry[lang];
  return { title: copy.title.replace(/\{(pet|place|order|item)\}/g, name ?? ""), body: copy.body.replace(/\{(pet|place|order|item)\}/g, name ?? "") };
}

// Cached per process: a language preference changes rarely, and this avoids an
// auth-service round trip on every notification.
const languageCache = new Map<string, { value: string; at: number }>();
const CACHE_TTL_MS = 5 * 60 * 1000;

/** Recipient's preferred language; English whenever it cannot be determined. */
export async function recipientLanguage(userId: string): Promise<string> {
  if (!userId) return "en";
  const cached = languageCache.get(userId);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.value;

  let language = "en";
  try {
    const response = await fetch(`${AUTH_SERVICE_URL}/api/auth/users/${encodeURIComponent(userId)}/language`, {
      headers: { "x-service-key": SERVICE_KEY },
    });
    if (response.ok) {
      const body = (await response.json()) as { data?: { language?: string } };
      const value = body.data?.language;
      if (value === "en" || value === "si" || value === "ta") language = value;
    }
  } catch (err) {
    console.warn("[clinic-service] language lookup failed", err);
  }
  languageCache.set(userId, { value: language, at: Date.now() });
  return language;
}
