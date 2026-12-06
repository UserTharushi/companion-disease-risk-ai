import sys
SRC = sys.argv[1]
s0 = open(SRC, encoding='utf-8').read()

# Keys are exact snippets of the English page (tag-bound where a word repeats).
EN = [
 'Suddi, the day she came home · 2018',
 '>A letter from Suddi<',
 'I came to you as a puppy.<br>I was healthy, playful, full of life.',
 'Then, week by week, I ate less.<br>I hid. I stayed alone.<br>I stopped playing with the others.',
 'You thought it was worms.<br>I know you tried everything.',
 'Please notice the next one sooner.',
 '>With love, Suddi<',
 'SathSuwā is decision support, not a diagnosis.<br>Always consult a licensed veterinarian.',
 'SathSuwā is decision support, not a diagnosis. Always consult a licensed veterinarian.',
 '>For every pet after her<',
 'Small signs.<br>Checked early.',
 "Your pet can't explain the pain. They hide it and keep wagging. You are the one who notices the small changes.",
 'Scan to open<br>SathSuwā',
 'A health check takes about a minute, in English, Sinhala or Tamil.',
 '<b>Notice</b>', 'Eating, drinking, energy, hiding, the tummy.',
 '<b>Check</b>', 'Answer six quick questions in SathSuwā.',
 '<b>Decide</b>', 'Know how soon to see a vet, and find one nearby.',
 '>Also in SathSuwā<', '<em>Find clinics &amp; book visits</em>', '<em>Vaccine reminders</em>', '<em>Pet boarding</em>', '<em>Pet shop</em>', '<em>AI chat</em>',
 'IN LOVING MEMORY OF',
 '<div class="name">Pretty (Suddi)</div>',
 '2018 to December 2025',
 'We thought it was normal.<br>Then we thought it was worms.<br><strong>It was kidney disease.</strong>',
 'Her story, and the small signs every pet owner should notice.',
 ">Suddi's true story<",
 'She hid it,<br>week by week.',
 'Seven healthy, playful years. Then small changes we called normal, until it was too late.',
 'Adopted as a puppy. Healthy, playful, full of life.',
 'Seven years healthy and engaged with the other pets.',
 '>Late Oct 2025<', "She isn't herself. We think it is normal.",
 '>Week by week<', 'Eating less, less active. She hides and stays alone.',
 '>Then<', 'We think it is worms and give worm tablets. She gets worse.',
 '>2nd week Nov<', 'A blood test shows high creatinine, consistent with kidney disease.',
 '>Nov 2025<', 'We try every treatment we can.',
 '>Early Dec<', 'She leaves us.',
 "Looking back, the signs were there for weeks. <span>We just didn't put them together.</span>",
 '>Small changes matter<',
 'Notice the<br>small things.',
 'Pets hide illness. The first signs are often small changes in everyday behaviour, easy to call normal.',
 '<b>Appetite</b>', 'Eating less, or refusing food.',
 '<b>Thirst &amp; urine</b>', 'Drinking far more, weeing more often.',
 '<b>Energy &amp; play</b>', 'Sleeping more, moving less.',
 '<b>Hiding, staying alone</b>', 'Avoiding you or the other pets.',
 '<b>Weight</b>', 'Getting thinner without a reason.',
 '<b>Tummy</b>', 'Vomiting or diarrhoea that keeps coming back.',
 '<b>Coat &amp; gums</b>', 'Dull coat, bad breath, pale gums.',
 '<b>Two or more?</b>', 'Together, for a few days: check now.',
 'Kidney disease is often found only by a blood test. The small signs at home are what tell you to get one.',
 '>Check, then decide<',
 'Not sure? Ask<br>SathSuwā first.',
 'SathSuwā looks at the signs together and tells you how soon to see a vet, so "maybe it\'s nothing" becomes a clear next step.',
 ">Suddi's signs, checked in SathSuwā<",
 '<span class="chip">Eating less</span>', '<span class="chip">Less active</span>', '<span class="chip">Diarrhoea</span>', '<span class="chip">About a week</span>',
 '<em>HIGH RISK</em>', '<b>See a vet within 24 hours.</b>',
 '>How soon to see a vet<',
 '<b>Urgent signs</b><span>Contact a vet today</span>',
 '<b>High</b><span>Within 24 hours</span>',
 '<b>Moderate</b><span>Within 48 hours</span>',
 '<b>Low</b><span>Keep watching, routine visit</span>',
 '>Then, with your vet<',
 '<b>Ask for blood and urine tests.</b> They find kidney disease early.',
 '<b>Follow the care plan,</b> including any special diet.',
 '<b>Keep checking.</b> SathSuwā keeps a trend of every check.',
]

SI = [
 'සුද්දි, ගෙදර ආ දවස · 2018',
 '>සුද්දිගෙන් ලියුමක්<',
 'මම ඔයා ළඟට ආවේ පොඩි පැටියෙක් විදිහට.<br>මම නිරෝගීව, සෙල්ලක්කාරව, ජීවයෙන් පිරිලා හිටියා.',
 'ඊට පස්සේ, සතියෙන් සතිය, මම කෑම අඩු කළා.<br>මම හැංගුණා. තනියම හිටියා.<br>අනිත් අය එක්ක සෙල්ලම් කරන එක නැවැත්තුවා.',
 'ඔයා හිතුවේ ඒ පණුවන් නිසා කියලා.<br>ඔයා පුළුවන් හැම දෙයක්ම කළා කියලා මම දන්නවා.',
 'ඊළඟ සුරතලාගේ වෙනස්කම් ඉක්මනින් දකින්න.',
 '>ආදරයෙන්, සුද්දි<',
 'SathSuwā තීරණ ගැනීමට සහාය වන මෙවලමකි, රෝග විනිශ්චයක් නොවේ.<br>සැමවිටම බලපත්‍රලාභී පශු වෛද්‍යවරයෙකුගෙන් විමසන්න.',
 'SathSuwā තීරණ ගැනීමට සහාය වන මෙවලමකි, රෝග විනිශ්චයක් නොවේ. සැමවිටම බලපත්‍රලාභී පශු වෛද්‍යවරයෙකුගෙන් විමසන්න.',
 '>ඇයට පසු එන සෑම සුරතලෙකු වෙනුවෙන්ම<',
 'කුඩා ලක්ෂණ.<br>කලින්ම පරීක්ෂා කරන්න.',
 'ඔබේ සුරතලාට වේදනාව කියන්න බැහැ. ඔවුන් එය සඟවාගෙන වලිගය වනනවා. කුඩා වෙනස්කම් දකින්නේ ඔබයි.',
 'SathSuwā විවෘත කිරීමට<br>ස්කෑන් කරන්න',
 'සෞඛ්‍ය පරීක්ෂාවකට විනාඩියක් පමණයි. සිංහල, දෙමළ හෝ ඉංග්‍රීසියෙන් කළ හැකියි.',
 '<b>දකින්න</b>', 'කෑම, වතුර බීම, ශක්තිය, සැඟවීම, බඩේ අමාරු.',
 '<b>පරීක්ෂා කරන්න</b>', 'SathSuwā හි කෙටි ප්‍රශ්න හයකට පිළිතුරු දෙන්න.',
 '<b>තීරණය කරන්න</b>', 'පශු වෛද්‍යවරයෙකු හමුවිය යුත්තේ කෙතරම් ඉක්මනින්ද දැනගෙන, ළඟම එකක් සොයාගන්න.',
 '>SathSuwā හි තවත්<', '<em>සායන සොයා වේලාවක් වෙන් කරන්න</em>', '<em>එන්නත් සිහිකැඳවීම්</em>', '<em>සුරතල් නවාතැන්</em>', '<em>සුරතල් සාප්පුව</em>', '<em>AI කතාබහ</em>',
 'ආදරණීය මතකය සඳහා',
 '<div class="name">ප්‍රිටී (සුද්දි)</div>',
 '2018 සිට 2025 දෙසැම්බර් දක්වා',
 'අපි හිතුවේ ඒක සාමාන්‍ය දෙයක් කියලා.<br>ඊට පස්සේ හිතුවා පණුවන් කියලා.<br><strong>ඒ වකුගඩු රෝගයක්.</strong>',
 'ඇගේ කතාව, සහ සෑම සුරතල් හිමිකරුවෙකුම දැකිය යුතු කුඩා ලක්ෂණ.',
 '>සුද්දිගේ සත්‍ය කතාව<',
 'ඇය එය සැඟවුවා,<br>සතියෙන් සතිය.',
 'නිරෝගී, සෙල්ලක්කාර වසර හතක්. ඉන්පසු අපි සාමාන්‍ය යැයි සිතූ කුඩා වෙනස්කම්, ප්‍රමාද වැඩි වන තුරු.',
 'පැටියෙකු ලෙස හදාගත්තා. නිරෝගී, සෙල්ලක්කාර, ජීවයෙන් පිරුණු.',
 'අනිත් සුරතලුන් සමඟ නිරෝගීව, ක්‍රියාශීලීව වසර හතක්.',
 '>2025 ඔක්. අග<', 'ඇය සුපුරුදු පරිදි නැහැ. අපි හිතුවේ සාමාන්‍ය දෙයක් කියලා.',
 '>සතියෙන් සතිය<', 'කෑම අඩුයි, ක්‍රියාශීලී බව අඩුයි. ඇය සැඟවී තනියම ඉන්නවා.',
 '>ඉන්පසු<', 'අපි පණුවන් කියලා හිතලා පණු පෙති දුන්නා. ඇය තවත් අසනීප වුණා.',
 '>නොවැ. 2 වන සතිය<', 'රුධිර පරීක්ෂාවෙන් ඉහළ ක්‍රියැටිනින් මට්ටමක් පෙන්නුවා. එය වකුගඩු රෝගයට ගැළපෙනවා.',
 '>2025 නොවැ.<', 'අපිට කළ හැකි සෑම ප්‍රතිකාරයක්ම කළා.',
 '>දෙසැ. මුල<', 'ඇය අපෙන් සමුගත්තා.',
 'ආපසු හැරී බලන විට, ලක්ෂණ සති ගණනක් තිස්සේ තිබුණා. <span>අපි ඒවා එකට ගලපා බැලුවේ නැහැ.</span>',
 '>කුඩා වෙනස්කම් වැදගත්<',
 'කුඩා දේවල්<br>දකින්න.',
 'සුරතලුන් අසනීප සඟවයි. මුල්ම ලක්ෂණ බොහෝවිට එදිනෙදා හැසිරීමේ කුඩා වෙනස්කම්. ඒවා සාමාන්‍ය යැයි සිතීම පහසුයි.',
 '<b>ආහාර රුචිය</b>', 'අඩුවෙන් කනවා, නැත්නම් කෑම ප්‍රතික්ෂේප කරනවා.',
 '<b>පිපාසය සහ මුත්‍රා</b>', 'වැඩිපුර වතුර බොනවා, නිතර මුත්‍රා කරනවා.',
 '<b>ශක්තිය සහ සෙල්ලම්</b>', 'වැඩිපුර නිදාගන්නවා, අඩුවෙන් චලනය වෙනවා.',
 '<b>සැඟවීම, තනිව සිටීම</b>', 'ඔබෙන් හෝ අනිත් සුරතලුන්ගෙන් ඈත් වෙනවා.',
 '<b>බර</b>', 'හේතුවක් නැතිව කෙට්ටු වෙනවා.',
 '<b>බඩ</b>', 'නැවත නැවත වමනය හෝ පාචනය.',
 '<b>ලොම් සහ විදුරුමස්</b>', 'අඳුරු ලොම්, මුඛ දුර්ගන්ධය, සුදුමැලි විදුරුමස්.',
 '<b>දෙකක් හෝ වැඩි?</b>', 'දින කිහිපයක් එකට නම්: දැන්ම පරීක්ෂා කරන්න.',
 'වකුගඩු රෝගය බොහෝවිට හඳුනාගන්නේ රුධිර පරීක්ෂාවකින් පමණයි. එය කරගන්න කියා ඔබට කියන්නේ නිවසේදී දකින කුඩා ලක්ෂණයි.',
 '>පරීක්ෂා කර, පසුව තීරණය කරන්න<',
 'විශ්වාස නැද්ද? මුලින්ම<br>SathSuwā ගෙන් අහන්න.',
 'SathSuwā ලක්ෂණ එකට සලකා බලා, පශු වෛද්‍යවරයෙකු හමුවිය යුත්තේ කෙතරම් ඉක්මනින්ද කියා කියයි. එවිට "සමහරවිට කමක් නැහැ" යන්න පැහැදිලි ඊළඟ පියවරක් වෙයි.',
 '>SathSuwā හි පරීක්ෂා කළ සුද්දිගේ ලක්ෂණ<',
 '<span class="chip">අඩුවෙන් කනවා</span>', '<span class="chip">ක්‍රියාශීලී බව අඩුයි</span>', '<span class="chip">පාචනය</span>', '<span class="chip">සතියක් පමණ</span>',
 '<em>ඉහළ අවදානම</em>', '<b>පැය 24ක් ඇතුළත පශු වෛද්‍යවරයෙකු හමුවන්න.</b>',
 '>පශු වෛද්‍යවරයෙකු හමුවිය යුත්තේ කවදාද<',
 '<b>හදිසි ලක්ෂණ</b><span>අදම පශු වෛද්‍යවරයෙකු අමතන්න</span>',
 '<b>ඉහළ</b><span>පැය 24ක් ඇතුළත</span>',
 '<b>මධ්‍යම</b><span>පැය 48ක් ඇතුළත</span>',
 '<b>අඩු</b><span>නිරීක්ෂණය කර, සාමාන්‍ය පරීක්ෂාවක්</span>',
 '>ඉන්පසු, ඔබේ පශු වෛද්‍යවරයා සමඟ<',
 '<b>රුධිර සහ මුත්‍රා පරීක්ෂා ඉල්ලන්න.</b> ඒවා වකුගඩු රෝගය කලින් හඳුනාගනී.',
 '<b>ප්‍රතිකාර සැලැස්ම අනුගමනය කරන්න,</b> විශේෂ ආහාර ඇතුළුව.',
 '<b>දිගටම පරීක්ෂා කරන්න.</b> SathSuwā සෑම පරීක්ෂාවකම ප්‍රවණතාව තබා ගනී.',
]

TA = [
 'சுட்டி, வீட்டுக்கு வந்த நாள் · 2018',
 '>சுட்டியின் கடிதம்<',
 'நான் உங்களிடம் ஒரு சிறு குட்டியாக வந்தேன்.<br>ஆரோக்கியமாக, விளையாட்டாக, உயிர்ப்புடன் இருந்தேன்.',
 'பிறகு, வாரம் வாரமாக, குறைவாகச் சாப்பிட்டேன்.<br>ஒளிந்துகொண்டேன். தனியாக இருந்தேன்.<br>மற்றவர்களுடன் விளையாடுவதை நிறுத்தினேன்.',
 'அது புழுக்கள் என்று நீங்கள் நினைத்தீர்கள்.<br>நீங்கள் எல்லாவற்றையும் முயன்றீர்கள் என்று எனக்குத் தெரியும்.',
 'அடுத்த செல்லத்தின் மாற்றங்களை விரைவில் கவனியுங்கள்.',
 '>அன்புடன், சுட்டி<',
 'SathSuwā முடிவெடுக்க உதவும் கருவி, நோயறிதல் அல்ல.<br>எப்போதும் உரிமம் பெற்ற கால்நடை மருத்துவரை அணுகவும்.',
 'SathSuwā முடிவெடுக்க உதவும் கருவி, நோயறிதல் அல்ல. எப்போதும் உரிமம் பெற்ற கால்நடை மருத்துவரை அணுகவும்.',
 '>அவளுக்குப் பின் வரும் ஒவ்வொரு செல்லத்துக்காகவும்<',
 'சிறிய அறிகுறிகள்.<br>விரைவில் சோதியுங்கள்.',
 'உங்கள் செல்லப்பிராணியால் வலியைச் சொல்ல முடியாது. அவை அதை மறைத்து வாலை ஆட்டுகின்றன. சிறிய மாற்றங்களைக் கவனிப்பவர் நீங்கள்தான்.',
 'ஸ்கேன் செய்து<br>SathSuwā-வைத் திறவுங்கள்',
 'ஒரு சுகாதாரப் பரிசோதனைக்கு சுமார் ஒரு நிமிடம். தமிழ், சிங்களம் அல்லது ஆங்கிலத்தில் செய்யலாம்.',
 '<b>கவனியுங்கள்</b>', 'உணவு, நீர் அருந்துதல், சுறுசுறுப்பு, ஒளிதல், வயிறு.',
 '<b>சோதியுங்கள்</b>', 'SathSuwā-வில் ஆறு சிறிய கேள்விகளுக்குப் பதிலளியுங்கள்.',
 '<b>முடிவெடுங்கள்</b>', 'எவ்வளவு விரைவில் மருத்துவரைப் பார்க்க வேண்டும் என அறிந்து, அருகிலுள்ளவரைக் கண்டறியுங்கள்.',
 '>SathSuwā-வில் மேலும்<', '<em>மருத்துவமனை முன்பதிவு</em>', '<em>தடுப்பூசி நினைவூட்டல்</em>', '<em>செல்லப்பிராணி தங்குமிடம்</em>', '<em>செல்லப்பிராணி கடை</em>', '<em>AI உரையாடல்</em>',
 'அன்பான நினைவில்',
 '<div class="name">பிரிட்டி (சுட்டி)</div>',
 '2018 முதல் டிசம்பர் 2025 வரை',
 'அது சாதாரணம் என்று நினைத்தோம்.<br>பிறகு புழுக்கள் என்று நினைத்தோம்.<br><strong>அது சிறுநீரக நோய்.</strong>',
 'அவளின் கதையும், ஒவ்வொரு உரிமையாளரும் கவனிக்க வேண்டிய சிறிய அறிகுறிகளும்.',
 '>சுட்டியின் உண்மைக் கதை<',
 'அவள் அதை மறைத்தாள்,<br>வாரம் வாரமாக.',
 'ஏழு ஆரோக்கியமான, விளையாட்டான ஆண்டுகள். பிறகு நாங்கள் சாதாரணம் என்று நினைத்த சிறிய மாற்றங்கள், தாமதமாகும் வரை.',
 'குட்டியாகத் தத்தெடுத்தோம். ஆரோக்கியமாக, விளையாட்டாக, உயிர்ப்புடன்.',
 'மற்ற செல்லங்களுடன் ஏழு ஆண்டுகள் ஆரோக்கியமாக, உற்சாகமாக.',
 '>அக். இறுதி 2025<', 'அவள் வழக்கம் போல் இல்லை. சாதாரணம் என்று நினைத்தோம்.',
 '>வாரம் வாரமாக<', 'குறைவாகச் சாப்பிடுகிறாள், சுறுசுறுப்பு குறைவு. ஒளிந்து தனியாக இருக்கிறாள்.',
 '>பிறகு<', 'புழுக்கள் என்று நினைத்து புழு மாத்திரை கொடுத்தோம். அவள் மேலும் மோசமானாள்.',
 '>நவ. 2ஆம் வாரம்<', 'இரத்தப் பரிசோதனையில் அதிக கிரியேட்டினின் இருந்தது. இது சிறுநீரக நோய்க்கு ஒத்தது.',
 '>நவ. 2025<', 'எங்களால் முடிந்த எல்லா சிகிச்சைகளையும் செய்தோம்.',
 '>டிச. தொடக்கம்<', 'அவள் எங்களை விட்டுப் பிரிந்தாள்.',
 'திரும்பிப் பார்க்கையில், அறிகுறிகள் வாரக்கணக்கில் இருந்தன. <span>நாங்கள் அவற்றை ஒன்றாக இணைத்துப் பார்க்கவில்லை.</span>',
 '>சிறிய மாற்றங்கள் முக்கியம்<',
 'சிறிய விஷயங்களைக்<br>கவனியுங்கள்.',
 'செல்லப்பிராணிகள் நோயை மறைக்கின்றன. முதல் அறிகுறிகள் பெரும்பாலும் அன்றாட நடத்தையில் சிறிய மாற்றங்கள். அவற்றைச் சாதாரணம் என்று நினைப்பது எளிது.',
 '<b>பசி</b>', 'குறைவாக உண்பது, அல்லது உணவை மறுப்பது.',
 '<b>தாகம் &amp; சிறுநீர்</b>', 'அதிகமாக நீர் குடிப்பது, அடிக்கடி சிறுநீர் கழிப்பது.',
 '<b>சுறுசுறுப்பு &amp; விளையாட்டு</b>', 'அதிகம் தூங்குவது, குறைவாக நகர்வது.',
 '<b>ஒளிதல், தனிமை</b>', 'உங்களையோ மற்ற செல்லங்களையோ தவிர்ப்பது.',
 '<b>எடை</b>', 'காரணமின்றி மெலிவது.',
 '<b>வயிறு</b>', 'மீண்டும் மீண்டும் வாந்தி அல்லது வயிற்றுப்போக்கு.',
 '<b>உரோமம் &amp; ஈறுகள்</b>', 'மங்கிய உரோமம், வாய் துர்நாற்றம், வெளிறிய ஈறுகள்.',
 '<b>இரண்டு அல்லது அதிகம்?</b>', 'சில நாட்கள் ஒன்றாக இருந்தால்: இப்போதே சோதியுங்கள்.',
 'சிறுநீரக நோய் பெரும்பாலும் இரத்தப் பரிசோதனையில் மட்டுமே கண்டறியப்படுகிறது. அதைச் செய்யச் சொல்வது வீட்டில் காணும் சிறிய அறிகுறிகள்தான்.',
 '>சோதித்து, பின் முடிவெடுங்கள்<',
 'உறுதியில்லையா?<br>SathSuwā-விடம் கேளுங்கள்.',
 'SathSuwā அறிகுறிகளை ஒன்றாகப் பார்த்து, எவ்வளவு விரைவில் மருத்துவரைப் பார்க்க வேண்டும் என்று சொல்கிறது. அப்போது "ஒன்றும் இல்லை போல" என்பது தெளிவான அடுத்த படியாகிறது.',
 '>SathSuwā-வில் சோதித்த சுட்டியின் அறிகுறிகள்<',
 '<span class="chip">குறைவாக உண்கிறது</span>', '<span class="chip">சுறுசுறுப்பு குறைவு</span>', '<span class="chip">வயிற்றுப்போக்கு</span>', '<span class="chip">சுமார் ஒரு வாரம்</span>',
 '<em>அதிக ஆபத்து</em>', '<b>24 மணி நேரத்துக்குள் மருத்துவரைப் பாருங்கள்.</b>',
 '>எவ்வளவு விரைவில் மருத்துவரைப் பார்க்க வேண்டும்<',
 '<b>அவசர அறிகுறிகள்</b><span>இன்றே மருத்துவரைத் தொடர்புகொள்ளுங்கள்</span>',
 '<b>அதிகம்</b><span>24 மணி நேரத்துக்குள்</span>',
 '<b>மிதம்</b><span>48 மணி நேரத்துக்குள்</span>',
 '<b>குறைவு</b><span>கவனித்து, வழக்கமான பரிசோதனை</span>',
 '>பிறகு, உங்கள் மருத்துவருடன்<',
 '<b>இரத்த, சிறுநீர் பரிசோதனைகளைக் கேளுங்கள்.</b> அவை சிறுநீரக நோயை முன்கூட்டியே கண்டறியும்.',
 '<b>சிகிச்சைத் திட்டத்தைப் பின்பற்றுங்கள்,</b> சிறப்பு உணவு உட்பட.',
 '<b>தொடர்ந்து சோதியுங்கள்.</b> SathSuwā ஒவ்வொரு சோதனையின் போக்கையும் வைத்திருக்கும்.',
]
assert len(EN) == len(SI) == len(TA), (len(EN), len(SI), len(TA))

TAG = {'si': 'සහචර සතුන් සඳහා AI-බලැති සෞඛ්‍ය සහාය', 'ta': 'செல்லப்பிராணிகளுக்கான AI-இயக்கும் சுகாதார ஆதரவு'}
OTHER = {'si': ('AI-Powered Companion Animal Health Support', '<span class="ta">' + TAG['ta'] + '</span>'),
         'ta': ('AI-Powered Companion Animal Health Support', '<span class="si">' + TAG['si'] + '</span>')}
EXTRA = {'si': """  h2 { font-size:15.5pt; } .back h2 { font-size:15pt; } .back .foot { padding-top:2.2mm; } .back .foot .langs { margin-top:1.2mm; }
  p { font-size:8.6pt; line-height:1.52; }
  .tl { margin-top:4.5mm; row-gap:2.9mm; } .tl dt { font-size:7.6pt; } .tl dd { font-size:8.3pt; line-height:1.45; }
  .story .quote { font-size:8.6pt; margin-top:4.5mm; padding:3.2mm 3.8mm; }
  .story .pets img { width:66mm; }
  .grid { margin-top:4mm; gap:2.1mm; } .tile { padding:2.6mm 2.8mm; }
  .tile i { width:7mm; height:7mm; } .tile i svg { width:4mm; height:4mm; }
  .tile b { font-size:8.6pt; margin-top:1.6mm; } .tile span { font-size:7.4pt; line-height:1.44; }
  .signs .note { margin-top:auto; } .signs .note p { font-size:7.9pt; }
  .card { margin-top:4mm; padding:3.3mm; } .chip { font-size:7.3pt; } .verdict b { font-size:8.8pt; }
  .scale { margin-top:4mm; gap:1.5mm; } .lv { font-size:7.7pt; }
  .then { margin-top:4mm; padding-top:3.4mm; } .then ul { gap:1.8mm; } .then li { font-size:7.7pt; line-height:1.46; }
  .decide .small { padding-top:2mm; }
""", 'ta': """  .also { margin-top:3mm; } .also .chips { margin-top:1.6mm; gap:1.2mm; } .also .ac { padding:.8mm 2mm .8mm 1.2mm; } .also .ac em { font-size:6.7pt; } .also .ac svg { width:3.1mm; height:3.1mm; } .steps { margin-top:3mm; gap:1.6mm; } .back .foot { padding-top:2.2mm; }
  .back .foot .langs { margin-top:1.6mm; } .back .lead { font-size:8.3pt !important; line-height:1.45 !important; } .step { padding:2mm 2.6mm !important; } .also { margin-top:2.2mm; } .also .chips { row-gap:1mm; display:grid; grid-template-columns:auto auto; justify-content:start; } .also .ac { justify-self:start; }
  .qr span { font-size:7.6pt !important; line-height:1.35 !important; } .qr { margin-top:3.5mm !important; } .back .rule { margin:3mm 0 3mm; }
  h2 { font-size:13pt; } .back h2 { font-size:13pt; }
  p { font-size:7.9pt; } .cover h1 { font-size:10.5pt; }
  .letter .body p { font-size:8.6pt; } .letter .photo { width:48mm; height:50mm; }
  .tl dd { font-size:7.4pt; } .tile b { font-size:7.8pt; } .tile span { font-size:6.8pt; }
  .then li { font-size:7.1pt; } .lv { font-size:7.1pt; grid-template-columns:3.2mm 24mm 1fr; }
  .story .pets img { width:56mm; } .story .quote { font-size:7.8pt; }
"""}
FONT = {'si': '"Noto Sans Sinhala"', 'ta': '"Noto Sans Tamil"'}

def build(lang, tr):
    s = s0
    for a, b in zip(EN, tr):
        n = s.count(a)
        assert n >= 1, (lang, a)
        s = s.replace(a, b)
    # Tagline under the logo in the page's language; the other two languages in the back footer.
    s = s.replace('<small>AI-Powered Companion Animal Health Support</small>', '<small>' + TAG[lang] + '</small>')
    old_langs = '<div class="langs"><span class="si">' + TAG['si'] + '</span><br><span class="ta">' + TAG['ta'] + '</span></div>'
    assert old_langs in s, 'langs'
    s = s.replace(old_langs, '<div class="langs">' + OTHER[lang][0] + '<br>' + OTHER[lang][1] + '</div>')
    s = s.replace('<dt>2018 to 2025</dt>', '<dt>%s</dt>' % {'si':'2018 සිට 2025','ta':'2018 முதல் 2025'}[lang])
    s = s.replace('<html lang="en">', '<html lang="%s">' % lang)
    s = s.replace("<title>Suddi's Story Leaflet</title>", "<title>Suddi's Story Leaflet (%s)</title>" % lang.upper())
    # Script-specific type: Sinhala/Tamil font first, no letter-spacing (it breaks joined letters),
    # headings a step smaller because the words are longer.
    css = """  body, .eyebrow, h1, h2, p, b, span, dt, dd, li, em, small, div { font-family: Figtree, %(f)s, sans-serif; }
  .eyebrow, .also-h, .scale .t, .then .t, .cover .mem { letter-spacing:0 !important; text-transform:none; font-size:8pt; }
  h2 { font-size:14.5pt; line-height:1.3; letter-spacing:0; margin-top:2mm; }
  .rule { margin:3mm 0 3mm; }
  .steps { margin-top:3.5mm; gap:1.8mm; } .also { margin-top:3.2mm; }
  .cover .name { font-size:21pt; line-height:1.25; letter-spacing:0; }
  .cover h1 { font-size:11.5pt; line-height:1.45; }
  .cover .sub { font-size:8pt; }
  .brand small { font-size:5.8pt; white-space:nowrap; }
  .letter .photo { width:52mm; height:56mm; }
  .letter .eyebrow { margin-top:5mm; }
  .letter .body p { font-size:9.2pt; line-height:1.55; }
  .letter .body p + p { margin-top:3mm; }
  .letter .sig { font-family:%(f)s, sans-serif !important; font-size:12pt; font-weight:700; margin-top:3mm; }
  p { font-size:8.3pt; line-height:1.5; }
  .qr { margin-top:4mm; } .back #qr, .back #qr img, .back #qr canvas { width:29mm !important; height:29mm !important; }
  .qr b { font-size:9.6pt; line-height:1.35; } .qr span { font-size:7.4pt; line-height:1.4; }
  .steps { margin-top:4.5mm; gap:2mm; } .step { padding:2.2mm 2.8mm; }
  .step b { font-size:8.8pt; } .step span { font-size:7.4pt; line-height:1.4; }
  .back .foot .langs { font-size:6.6pt; }
  .tl { margin-top:4mm; grid-template-columns:22mm 1fr; row-gap:2.2mm; } .tl::before { left:23.5mm; }
  .tl dt { font-size:7.2pt; } .tl dd { font-size:7.8pt; line-height:1.42; }
  .story .quote { font-size:8.2pt; line-height:1.48; margin-top:4mm; padding:3mm 3.6mm; }
  .back h2 { font-size:14.5pt; }
  .story .pets img { width:64mm; }
  .grid { margin-top:3.5mm; gap:1.8mm; } .tile { padding:2.3mm 2.6mm; }
  .tile i { width:6.6mm; height:6.6mm; } .tile i svg { width:3.8mm; height:3.8mm; }
  .tile b { font-size:8.3pt; line-height:1.28; margin-top:1.4mm; } .tile span { font-size:7.1pt; line-height:1.42; }
  .signs .note p { font-size:7.5pt; } .signs .note { margin-top:3mm; }
  .card { margin-top:3.5mm; padding:3mm; }
  .chip { font-size:7pt; } .verdict b { font-size:8.4pt; } .verdict em { letter-spacing:0; font-size:6.8pt; }
  .scale { margin-top:3.5mm; gap:1.2mm; }
  .lv { grid-template-columns:3.2mm 22mm 1fr; font-size:7.4pt; line-height:1.35; }
  .then { margin-top:3.5mm; padding-top:3mm; } .then ul { gap:1.5mm; }
  .then li { font-size:7.4pt; line-height:1.42; }
  .small { font-size:6.6pt; }
%(extra)s""" % {'f': FONT[lang], 'extra': EXTRA[lang]}
    s = s.replace('</style>', css + '</style>', 1)
    return s

import os
out = os.path.dirname(SRC)
for lang, tr in (('si', SI), ('ta', TA)):
    open(os.path.join(out, 'leaflet-v3-%s.html' % lang), 'w', encoding='utf-8').write(build(lang, tr))
    print('wrote', lang)
