/**
 * translationService — Phase 24: real-time language bridge.
 *
 * Provides deterministic demo translation between regional languages and
 * English. This is NOT a full machine-translation engine; it is a small,
 * clearly-labelled phrase dictionary that keeps the voice-translation UX
 * functional without a backend translation endpoint or an external MT SDK.
 *
 * The existing architecture already ships honest mock/demo providers
 * (MockSTT, MockAIProvider, mockConversationApi), and this service follows
 * that same pattern: real deterministic behavior for the phrases it knows,
 * and an explicit "no demo translation" result for everything else — never
 * a fabricated translation.
 */

import type { LanguageCode } from '../../types';
import { LANGUAGE_METADATA } from '../language/LanguageService';

export interface TranslationResult {
  sourceText: string;
  sourceLanguage: LanguageCode;
  targetText: string;
  targetLanguage: LanguageCode;
  /** Always true in the current demo implementation. */
  isDemo: boolean;
}

/** A translation that maps a normalized source phrase to its target text. */
type DemoEntry = { from: LanguageCode; to: LanguageCode; source: string; target: string };

const DEMO_ENTRIES: DemoEntry[] = [
  // ── Hindi → English ───────────────────────────────────────────────────────
  { from: 'hi', to: 'en', source: 'mujhe scholarship chahiye', target: 'I need a scholarship for my education.' },
  { from: 'hi', to: 'en', source: 'mujhe scholarship mil sakti hai', target: 'Am I eligible for a scholarship?' },
  { from: 'hi', to: 'en', source: 'mujhe scheme ke liye apply karna hai', target: 'I want to apply for a government scheme.' },
  { from: 'hi', to: 'en', source: 'mujhe padhai ke liye madad chahiye', target: 'I need financial help for my education.' },
  { from: 'hi', to: 'en', source: 'mujhe income certificate banana hai', target: 'I need to get an income certificate.' },
  { from: 'hi', to: 'en', source: 'najdiki government office kahan hai', target: 'Where is the nearest government office?' },
  { from: 'hi', to: 'en', source: 'kripya madad karein', target: 'Please help me.' },
  { from: 'hi', to: 'en', source: 'dhanyavaad', target: 'Thank you.' },
  { from: 'hi', to: 'en', source: 'aap kaise hain', target: 'How are you?' },
  { from: 'hi', to: 'en', source: 'mujhe hospital jaana hai', target: 'I need to go to the hospital.' },
  // MockSTT default hi transcript and common talk-back phrases
  { from: 'hi', to: 'en', source: 'mere liye koi scholarship hai', target: 'Is there any scholarship for me?' },
  { from: 'hi', to: 'en', source: 'mujhe doctor ke paas jaana hai', target: 'I need to see a doctor.' },
  { from: 'hi', to: 'en', source: 'kya aap angreji bolte hain', target: 'Do you speak English?' },
  { from: 'hi', to: 'en', source: 'mujhe station jaana hai', target: 'I need to go to the station.' },
  { from: 'hi', to: 'en', source: 'mujhe kal bank jaana hai', target: 'I need to go to the bank tomorrow.' },

  // ── Gujarati → English ───────────────────────────────────────────────────
  { from: 'gu', to: 'en', source: 'mhare lai scholarship joie', target: 'I need a scholarship for my education.' },
  { from: 'gu', to: 'en', source: 'mari scholarship mil shakse', target: 'Am I eligible for a scholarship?' },
  { from: 'gu', to: 'en', source: 'marem scheme mate apply karvu che', target: 'I want to apply for a government scheme.' },
  { from: 'gu', to: 'en', source: 'padhai mate madad joie', target: 'I need financial help for my education.' },
  { from: 'gu', to: 'en', source: 'aabhar', target: 'Thank you.' },
  { from: 'gu', to: 'en', source: 'tame kem cho', target: 'How are you?' },
  // MockSTT default gu transcript
  { from: 'gu', to: 'en', source: 'mara mate koi scholarship che', target: 'Is there any scholarship for me?' },

  // ── Marathi → English ───────────────────────────────────────────────────
  { from: 'mr', to: 'en', source: 'mala scholarship lagle', target: 'I need a scholarship for my education.' },
  { from: 'mr', to: 'en', source: 'mala schemesh sathi apply karaychay', target: 'I want to apply for a government scheme.' },
  { from: 'mr', to: 'en', source: 'mala padayat madad lage', target: 'I need financial help for my education.' },
  { from: 'mr', to: 'en', source: 'kripaya madad kara', target: 'Please help me.' },
  { from: 'mr', to: 'en', source: 'dhanyavaad', target: 'Thank you.' },
  { from: 'mr', to: 'en', source: 'tumhi kasa ahot', target: 'How are you?' },

  // ── Bengali → English ────────────────────────────────────────────────────
  { from: 'bn', to: 'en', source: 'amake scholarship lagbe', target: 'I need a scholarship for my education.' },
  { from: 'bn', to: 'en', source: 'amake schemear jnno apply korte hobe', target: 'I want to apply for a government scheme.' },
  { from: 'bn', to: 'en', source: 'amake padhai bassanr jonno sahayjo lagbe', target: 'I need financial help for my education.' },
  { from: 'bn', to: 'en', source: 'dhaneybaad', target: 'Thank you.' },
  { from: 'bn', to: 'en', source: 'apni kemon achhen', target: 'How are you?' },

  // ── Punjabi → English ──────────────────────────────────────────────────
  { from: 'pa', to: 'en', source: 'mera scholarship chahidi', target: 'I need a scholarship for my education.' },
  { from: 'pa', to: 'en', source: 'mera scheme nu apply karna', target: 'I want to apply for a government scheme.' },
  { from: 'pa', to: 'en', source: 'padhai vich madad chahidi', target: 'I need financial help for my education.' },
  { from: 'pa', to: 'en', source: 'kripya madad kro', target: 'Please help me.' },
  { from: 'pa', to: 'en', source: 'dhanyavaad', target: 'Thank you.' },
  { from: 'pa', to: 'en', source: 'tusi ki haal ho', target: 'How are you?' },

  // ── Tamil → English ─────────────────────────────────────────────────────
  { from: 'ta', to: 'en', source: 'engekku scholarship venum', target: 'I need a scholarship for my education.' },
  { from: 'ta', to: 'en', source: 'engekku scheme apply pannanum', target: 'I want to apply for a government scheme.' },
  { from: 'ta', to: 'en', source: 'padi thodangum madhyamam venum', target: 'I need financial help for my education.' },
  { from: 'ta', to: 'en', source: 'uthavamaatukkalum enna', target: 'How are you?' },
  { from: 'ta', to: 'en', source: 'nanri', target: 'Thank you.' },

  // ── Telugu → English ───────────────────────────────────────────────────
  { from: 'te', to: 'en', source: 'naaku scholarship kavali', target: 'I need a scholarship for my education.' },
  { from: 'te', to: 'en', source: 'naaku scheme ki apply cheyyalani', target: 'I want to apply for a government scheme.' },
  { from: 'te', to: 'en', source: 'paddhati kosam sahayam kavali', target: 'I need financial help for my education.' },
  { from: 'te', to: 'en', source: 'dhanyavaadalu', target: 'Thank you.' },
  { from: 'te', to: 'en', source: 'meeku ela undi', target: 'How are you?' },

  // ── Kannada → English ───────────────────────────────────────────────────
  { from: 'kn', to: 'en', source: 'nange scholarship beku', target: 'I need a scholarship for my education.' },
  { from: 'kn', to: 'en', source: 'nange scheme-ge apply madalu beku', target: 'I want to apply for a government scheme.' },
  { from: 'kn', to: 'en', source: 'nimage oorvaga sahaya beku', target: 'I need financial help for my education.' },
  { from: 'kn', to: 'en', source: 'nanage heluvaaga', target: 'How are you?' },
  { from: 'kn', to: 'en', source: 'nanu dhanyavaad', target: 'Thank you.' },

  // ── Malayalam → English ─────────────────────────────────────────────────
  { from: 'ml', to: 'en', source: 'enikk scholarship vENam', target: 'I need a scholarship for my education.' },
  { from: 'ml', to: 'en', source: 'enikk scheme-il apply cheyyendiyu', target: 'I want to apply for a government scheme.' },
  { from: 'ml', to: 'en', source: 'padi vangi sahayam vENam', target: 'I need financial help for my education.' },
  { from: 'ml', to: 'en', source: 'ningal enthaanu', target: 'How are you?' },
  { from: 'ml', to: 'en', source: 'nandiy', target: 'Thank you.' },

  // ── Odia → English ─────────────────────────────────────────────────────
  { from: 'or', to: 'en', source: 'moe scholarship laage', target: 'I need a scholarship for my education.' },
  { from: 'or', to: 'en', source: 'moe scheme ra apply karibare', target: 'I want to apply for a government scheme.' },
  { from: 'or', to: 'en', source: 'padhane sahaja laage', target: 'I need financial help for my education.' },
  { from: 'or', to: 'en', source: 'apana kene achha', target: 'How are you?' },
  { from: 'or', to: 'en', source: 'dhanyabaad', target: 'Thank you.' },

  // ── Assamese → English ──────────────────────────────────────────────────
  { from: 'as', to: 'en', source: 'moi scholarship paowa dorkar', target: 'I need a scholarship for my education.' },
  { from: 'as', to: 'en', source: 'moi scheme apply koribo dorkar', target: 'I want to apply for a government scheme.' },
  { from: 'as', to: 'en', source: 'tumi kemon achho', target: 'How are you?' },
  { from: 'as', to: 'en', source: 'dhanyabaad', target: 'Thank you.' },

  // ── Urdu → English ─────────────────────────────────────────────────────
  { from: 'ur', to: 'en', source: 'mujhe scholarship chahiye', target: 'I need a scholarship for my education.' },
  { from: 'ur', to: 'en', source: 'mujhe scheme ke liye apply karna hai', target: 'I want to apply for a government scheme.' },
  { from: 'ur', to: 'en', source: 'tashrif rakhien', target: 'Thank you.' },
  { from: 'ur', to: 'en', source: 'aap kaisay hain', target: 'How are you?' },
  { from: 'ur', to: 'en', source: 'madad farmayein', target: 'Please help me.' },

  // ── Nepali → English ───────────────────────────────────────────────────
  { from: 'ne', to: 'en', source: 'malai scholarship chha', target: 'I need a scholarship for my education.' },
  { from: 'ne', to: 'en', source: 'malai scheme ma apply garnu xa', target: 'I want to apply for a government scheme.' },
  { from: 'ne', to: 'en', source: 'kripaya madad garam', target: 'Please help me.' },
  { from: 'ne', to: 'en', source: 'dhanyabaad', target: 'Thank you.' },
  { from: 'ne', to: 'en', source: 'tapai kasto hunchha', target: 'How are you?' },

  // ── Sindhi → English ───────────────────────────────────────────────────
  { from: 'sd', to: 'en', source: 'aqaa scholarship jo zaroor aahe', target: 'I need a scholarship for my education.' },
  { from: 'sd', to: 'en', source: 'aqaa scheme ma apply karan bun', target: 'I want to apply for a government scheme.' },
  { from: 'sd', to: 'en', source: 'meharbaani', target: 'Thank you.' },
  { from: 'sd', to: 'en', source: 'tusi ki haal aaho', target: 'How are you?' },

  // ── Kashmiri → English ──────────────────────────────────────────────────
  { from: 'ks', to: 'en', source: 'mye scholarship chu traaf', target: 'I need a scholarship for my education.' },
  { from: 'ks', to: 'en', source: 'mye scheme ta apply karith chu', target: 'I want to apply for a government scheme.' },
  { from: 'ks', to: 'en', source: 'kyah mojjaa karith', target: 'Please help me.' },
  { from: 'ks', to: 'en', source: 'shukriyaa', target: 'Thank you.' },
  { from: 'ks', to: 'en', source: 'chhu tse ki zanaan', target: 'How are you?' },

  // ── Maithili → English ─────────────────────────────────────────────────
  { from: 'mai', to: 'en', source: 'हमरा छोटुए लेली छात्रवृत्ति चाही', target: 'I need a scholarship for my education.' },
  { from: 'mai', to: 'en', source: 'हमरा स्कीम मे आवेदन देनै छै', target: 'I want to apply for a government scheme.' },
  { from: 'mai', to: 'en', source: 'धन्यबाद', target: 'Thank you.' },
  { from: 'mai', to: 'en', source: 'राउर संग कथम?', target: 'How are you?' },

  // ── Dogri → English ────────────────────────────────────────────────────
  { from: 'doi', to: 'en', source: 'mera scholarship chaida', target: 'I need a scholarship for my education.' },
  { from: 'doi', to: 'en', source: 'mera scheme da apply karna', target: 'I want to apply for a government scheme.' },
  { from: 'doi', to: 'en', source: 'dhanyavaad', target: 'Thank you.' },
  { from: 'doi', to: 'en', source: 'tusi ki haal aa', target: 'How are you?' },

  // ── Santali → English ───────────────────────────────────────────────────
  { from: 'sat', to: 'en', source: 'endoak scholarship lagibo', target: 'I need a scholarship for my education.' },
  { from: 'sat', to: 'en', source: 'endoak scheme re apply kana', target: 'I want to apply for a government scheme.' },
  { from: 'sat', to: 'en', source: 'mohar', target: 'Thank you.' },

  // ── Bodo → English ─────────────────────────────────────────────────────
  { from: 'brx', to: 'en', source: 'nangni scholarship nangni', target: 'I need a scholarship for my education.' },
  { from: 'brx', to: 'en', source: 'nangni scheme re apply dana', target: 'I want to apply for a government scheme.' },
  { from: 'brx', to: 'en', source: 'thoi', target: 'Thank you.' },

  // ── Konkani → English ───────────────────────────────────────────────────
  { from: 'kon', to: 'en', source: 'mhojem scholarship zata', target: 'I need a scholarship for my education.' },
  { from: 'kon', to: 'en', source: 'mhoje scheme chi apply karpak', target: 'I want to apply for a government scheme.' },
  { from: 'kon', to: 'en', source: 'dhonyawaad', target: 'Thank you.' },
  { from: 'kon', to: 'en', source: 'tuzo kai xika', target: 'How are you?' },

  // ── Mizo → English ─────────────────────────────────────────────────────
  { from: 'lus', to: 'en', source: 'ka hmuh hi scholarship a mamawh', target: 'I need a scholarship for my education.' },
  { from: 'lus', to: 'en', source: 'ka scheme-ah hmuh hi apply rawh', target: 'I want to apply for a government scheme.' },
  { from: 'lus', to: 'en', source: 'tawng tai', target: 'Thank you.' },
  { from: 'lus', to: 'en', source: 'kan ngei em?', target: 'How are you?' },

  // ── English → Hindi ─────────────────────────────────────────────────────
  { from: 'en', to: 'hi', source: 'i need a scholarship', target: 'मुझे छात्रवृत्ति चाहिए।' },
  { from: 'en', to: 'hi', source: 'am i eligible for a scholarship', target: 'क्या मुझे छात्रवृत्ति मिल सकती है?' },
  { from: 'en', to: 'hi', source: 'i want to apply for a scheme', target: 'मैं एक योजना के लिए आवेदन करना चाहता हूँ।' },
  { from: 'en', to: 'hi', source: 'i need financial help for education', target: 'मुझे पढ़ाई के लिए वित्तीय सहायता चाहिए।' },
  { from: 'en', to: 'hi', source: 'where is the nearest government office', target: 'नज़दीकी सरकारी कार्यालय कहाँ है?' },
  { from: 'en', to: 'hi', source: 'please help me', target: 'कृपया मेरी मदद करें।' },
  { from: 'en', to: 'hi', source: 'thank you', target: 'धन्यवाद।' },
  { from: 'en', to: 'hi', source: 'how are you', target: 'आप कैसे हैं?' },
  // Reverse-direction pairs for the demo loop alternation:
  { from: 'en', to: 'hi', source: 'i need to go to the station', target: 'मुझे स्टेशन जाना है।' },
  { from: 'en', to: 'hi', source: 'i need to see a doctor', target: 'मुझे डॉक्टर से मिलना है।' },
  // MockSTT default en transcript and common talk-back phrases
  { from: 'en', to: 'hi', source: 'what can you help me with', target: 'आप मेरी किस तरह मदद कर सकते हैं?' },
  { from: 'en', to: 'hi', source: 'is there any scholarship for me', target: 'क्या मेरे लिए कोई छात्रवृत्ति है?' },
  { from: 'en', to: 'hi', source: 'i need to see a doctor', target: 'मुझे डॉक्टर से मिलना है।' },
  { from: 'en', to: 'hi', source: 'can you help me', target: 'क्या आप मेरी मदद कर सकते हैं?' },
  { from: 'en', to: 'hi', source: 'where is the nearest hospital', target: 'सबसे नज़दीकी अस्पताल कहाँ है?' },
  { from: 'en', to: 'hi', source: 'i need to go to the station', target: 'मुझे स्टेशन जाना है।' },

  // ── English → Gujarati ──────────────────────────────────────────────────
  { from: 'en', to: 'gu', source: 'i need a scholarship', target: 'મારે શરણાગતિ જોઈએ છે.' },
  { from: 'en', to: 'gu', source: 'am i eligible for a scholarship', target: 'શું મારે શરણાગતિ મળી શકે?' },
  { from: 'en', to: 'gu', source: 'i want to apply for a scheme', target: 'મારે એક યોજના માટે અરજી કરવી છે.' },
  { from: 'en', to: 'gu', source: 'please help me', target: 'કૃપા કરીને મને મદદ કરો.' },
  { from: 'en', to: 'gu', source: 'thank you', target: 'આભાર.' },
  { from: 'en', to: 'gu', source: 'how are you', target: 'તમે કેમ છો?' },

  // ── English → Marathi ──────────────────────────────────────────────────
  { from: 'en', to: 'mr', source: 'i need a scholarship', target: 'मला शिष्यवृत्ती हवी आहे.' },
  { from: 'en', to: 'mr', source: 'i want to apply for a scheme', target: 'मला एका योजनेसाठी अर्ज करायचा आहे.' },
  { from: 'en', to: 'mr', source: 'please help me', target: 'कृपया मदत करा.' },
  { from: 'en', to: 'mr', source: 'thank you', target: 'धन्यवाद.' },
  { from: 'en', to: 'mr', source: 'how are you', target: 'तुम्ही कसे आहात?' },

  // ── English → Bengali ───────────────────────────────────────────────────
  { from: 'en', to: 'bn', source: 'i need a scholarship', target: 'আমার বৃত্তি প্রয়োজন।' },
  { from: 'en', to: 'bn', source: 'i want to apply for a scheme', target: 'আমি একটি স্কিমের জন্য আবেদন করতে চাই।' },
  { from: 'en', to: 'bn', source: 'please help me', target: 'অনুগ্রহ করে সাহায্য করুন।' },
  { from: 'en', to: 'bn', source: 'thank you', target: 'ধন্যবাদ।' },
  { from: 'en', to: 'bn', source: 'how are you', target: 'আপনি কেমন আছেন?' },

  // ── English → Punjabi ───────────────────────────────────────────────────
  { from: 'en', to: 'pa', source: 'i need a scholarship', target: 'ਮੈਨੂੰ ਵਿਦਿਆਰਥੀ ਧਨ ਚਾਹੀਦਾ ਹੈ।' },
  { from: 'en', to: 'pa', source: 'i want to apply for a scheme', target: 'ਮੈਂ ਇੱਕ ਸਕੀਮ ਲਈ ਅਰਜ਼ੀ ਦੇਣੀ ਚਾਹੁੰਦਾ ਹਾਂ।' },
  { from: 'en', to: 'pa', source: 'please help me', target: 'ਕਿਰਪਾ ਕਰਕੇ ਮੇਰੀ ਮਦਦ ਕਰੋ।' },
  { from: 'en', to: 'pa', source: 'thank you', target: 'ਧੰਨਵਾਦ।' },
  { from: 'en', to: 'pa', source: 'how are you', target: 'ਤੁਸੀਂ ਕਿਵੇਂ ਹੋ?' },

  // ── English → Tamil ─────────────────────────────────────────────────────
  { from: 'en', to: 'ta', source: 'i need a scholarship', target: 'எனக்கு உதவித்தொகை வேண்டும்.' },
  { from: 'en', to: 'ta', source: 'i want to apply for a scheme', target: 'ஒரு திட்டத்திற்கு விண்ணப்பிக்க விரும்புகிறேன்.' },
  { from: 'en', to: 'ta', source: 'please help me', target: 'தயவு செய்து உதவி செய்யுங்கள்.' },
  { from: 'en', to: 'ta', source: 'thank you', target: 'நன்றி.' },
  { from: 'en', to: 'ta', source: 'how are you', target: 'நீங்கள் எப்படி இருக்கிறீர்கள்?' },

  // ── English → Telugu ───────────────────────────────────────────────────
  { from: 'en', to: 'te', source: 'i need a scholarship', target: 'నాకు విద్యా ఫలాలు కావాలి.' },
  { from: 'en', to: 'te', source: 'i want to apply for a scheme', target: 'నేను ఒక పథకం కోసం దరఖాస్తు చేయాలనుకుంటున్నాను.' },
  { from: 'en', to: 'te', source: 'please help me', target: 'దయచేసి నాకు సహాయం చేయండి.' },
  { from: 'en', to: 'te', source: 'thank you', target: 'ధన్యవాదాలు.' },
  { from: 'en', to: 'te', source: 'how are you', target: 'మీరు ఎలా ఉన్నారు?' },

  // ── English → Kannada ───────────────────────────────────────────────────
  { from: 'en', to: 'kn', source: 'i need a scholarship', target: 'ನನಗೆ ವಿದ್ಯಾರ್ಥಿವೇತನ ಬೇಕು.' },
  { from: 'en', to: 'kn', source: 'i want to apply for a scheme', target: 'ನಾನು ಒಂದು ಯೋಜನೆಗೆ ಅರ್ಜಿ ಸಲ್ಲಿಸಬೇಕೆಂದು ಬಯಸುತ್ತೇನೆ.' },
  { from: 'en', to: 'kn', source: 'please help me', target: 'ದಯವಿಟ್ಟು ನನಗೆ ಸಹಾಯ ಮಾಡಿ.' },
  { from: 'en', to: 'kn', source: 'thank you', target: 'ಧನ್ಯವಾದಗಳು.' },
  { from: 'en', to: 'kn', source: 'how are you', target: 'ನೀವು ಹೇಗಿದ್ದೀರಿ?' },

  // ── English → Malayalam ─────────────────────────────────────────────────
  { from: 'en', to: 'ml', source: 'i need a scholarship', target: 'എനിക്ക് സ്കോളർഷിപ്പ് വേണം.' },
  { from: 'en', to: 'ml', source: 'i want to apply for a scheme', target: 'ഞാൻ ഒരു പദ്ധതിക്ക് അപേക്ഷ നൽകണം.' },
  { from: 'en', to: 'ml', source: 'please help me', target: 'ദയവായി സഹായിക്കൂ.' },
  { from: 'en', to: 'ml', source: 'thank you', target: 'നന്ദി.' },
  { from: 'en', to: 'ml', source: 'how are you', target: 'നിങ്ങൾ എങ്ങനെയാണ്?' },

  // ── English → Odia ─────────────────────────────────────────────────────
  { from: 'en', to: 'or', source: 'i need a scholarship', target: 'ମୋର ଛାତ୍ରବୃତ୍ତି ଲୋଡ଼।' },
  { from: 'en', to: 'or', source: 'i want to apply for a scheme', target: 'ମୁଁ ଗୋଟିଏ ସ୍କିମ ପାଇଁ ଆବେଦନ କରିବି।' },
  { from: 'en', to: 'or', source: 'please help me', target: 'ଦୟା କରି ସାହାଯ୍ୟ କରନ୍ତୁ।' },
  { from: 'en', to: 'or', source: 'thank you', target: 'ଧନ୍ୟବାଦ।' },
  { from: 'en', to: 'or', source: 'how are you', target: 'ଆପଣ କେମନ ଅଛନ୍ତି?' },

  // ── English → Assamese ─────────────────────────────────────────────────
  { from: 'en', to: 'as', source: 'i need a scholarship', target: 'মোক বৃত্তিৰ দৰকাৰ।' },
  { from: 'en', to: 'as', source: 'i want to apply for a scheme', target: 'মই এটা আঁচনিৰ বাবে আবেদন কৰিব খুজিছো।' },
  { from: 'en', to: 'as', source: 'please help me', target: 'অনুগ্রহ কৰি সহায় কৰক।' },
  { from: 'en', to: 'as', source: 'thank you', target: 'ধন্যবাদ।' },
  { from: 'en', to: 'as', source: 'how are you', target: 'আপোনাৱ কেনেকুৱা আছে?' },

  // ── English → Urdu ─────────────────────────────────────────────────────
  { from: 'en', to: 'ur', source: 'i need a scholarship', target: 'مجھے نے کاٹھ چاہیے۔' },
  { from: 'en', to: 'ur', source: 'i want to apply for a scheme', target: 'میں ایک سکیم کے لیے درخواست دینا چاہتا ہوں۔' },
  { from: 'en', to: 'ur', source: 'please help me', target: 'مدد فرمائیں۔' },
  { from: 'en', to: 'ur', source: 'thank you', target: 'شکریہ۔' },
  { from: 'en', to: 'ur', source: 'how are you', target: 'آپ کیسے ہیں؟' },

  // ── English → Nepali ───────────────────────────────────────────────────
  { from: 'en', to: 'ne', source: 'i need a scholarship', target: 'मलाई छात्रवृत्ति चाहिन्छ।' },
  { from: 'en', to: 'ne', source: 'i want to apply for a scheme', target: 'म एक योजनाको लागि आवेदन दिन चाहन्छु।' },
  { from: 'en', to: 'ne', source: 'please help me', target: 'कृपया मदत गर्नुहोस्।' },
  { from: 'en', to: 'ne', source: 'thank you', target: 'धन्यवाद।' },
  { from: 'en', to: 'ne', source: 'how are you', target: 'तपाईं कस्तो हुनुहुन्छ?' },

  // ── English → Sindhi ──────────────────────────────────────────────────
  { from: 'en', to: 'sd', source: 'i need a scholarship', target: 'مجهي اسکالر شپ گهرجي.' },
  { from: 'en', to: 'sd', source: 'please help me', target: 'مهرباني ڪري مدد ڪيو.' },
  { from: 'en', to: 'sd', source: 'thank you', target: 'مهرباني.' },

  // ── English → Kashmiri ────────────────────────────────────────────────
  { from: 'en', to: 'ks', source: 'i need a scholarship', target: 'چَے کہ scholarship بُکا لاگے۔' },
  { from: 'en', to: 'ks', source: 'please help me', target: 'کرم امن کری thawoni madad.' },
  { from: 'en', to: 'ks', source: 'thank you', target: 'شُکریہ۔' },

  // ── English → Maithili ─────────────────────────────────────────────────
  { from: 'en', to: 'mai', source: 'i need a scholarship', target: 'हमरा छात्रवृत्ति चाही।' },
  { from: 'en', to: 'mai', source: 'please help me', target: 'कृपया मदत करू।' },
  { from: 'en', to: 'mai', source: 'thank you', target: 'धन्यबाद।' },

  // ── English → Dogri ─────────────────────────────────────────────────────
  { from: 'en', to: 'doi', source: 'i need a scholarship', target: 'मेरी scholarship chahidi aahe.' },
  { from: 'en', to: 'doi', source: 'please help me', target: 'kripaya madad karo.' },
  { from: 'en', to: 'doi', source: 'thank you', target: 'dhanyavaad.' },

  // ── English → Santali ──────────────────────────────────────────────────
  { from: 'en', to: 'sat', source: 'i need a scholarship', target: 'ondoak scholarship lagibo.' },
  { from: 'en', to: 'sat', source: 'please help me', target: 'kajramana mojna.' },
  { from: 'en', to: 'sat', source: 'thank you', target: 'mohar.' },

  // ── English → Bodo ─────────────────────────────────────────────────────
  { from: 'en', to: 'brx', source: 'i need a scholarship', target: 'nangni scholarship nangni.' },
  { from: 'en', to: 'brx', source: 'please help me', target: 'ani gise thoi.' },
  { from: 'en', to: 'brx', source: 'thank you', target: 'thoi.' },

  // ── English → Konkani ──────────────────────────────────────────────────
  { from: 'en', to: 'kon', source: 'i need a scholarship', target: 'mhojem scholarship zata.' },
  { from: 'en', to: 'kon', source: 'please help me', target: 'kripaya madat ghat.' },
  { from: 'en', to: 'kon', source: 'thank you', target: 'dhonyawaad.' },

  // ── English → Mizo ─────────────────────────────────────────────────────
  { from: 'en', to: 'lus', source: 'i need a scholarship', target: 'ka hmuh hi scholarship a mamawh.' },
  { from: 'en', to: 'lus', source: 'please help me', target: 'nganba rawh.' },
  { from: 'en', to: 'lus', source: 'thank you', target: 'tawng tai.' },
];

function normalize(text: string): string {
  return text.trim().toLowerCase().replace(/[।.?!,]+$/g, '');
}

/**
 * Translate text between two languages using the demo dictionary.
 * Returns null when no demo translation exists — the caller must NOT
 * fabricate a result.
 */
export function translateText(
  text: string,
  sourceLanguage: LanguageCode,
  targetLanguage: LanguageCode
): TranslationResult | null {
  if (sourceLanguage === targetLanguage) return null;

  const needle = normalize(text);
  const match = DEMO_ENTRIES.find(
    (e) => e.from === sourceLanguage && e.to === targetLanguage && normalize(e.source) === needle
  );

  if (!match) return null;

  return {
    sourceText: text.trim(),
    sourceLanguage,
    targetText: match.target,
    targetLanguage,
    isDemo: true,
  };
}

/**
 * Human-readable language label for the translation selector.
 */
export function languageLabel(lang: LanguageCode): string {
  return LANGUAGE_METADATA[lang]?.nativeName || LANGUAGE_METADATA[lang]?.name || lang;
}

export const TRANSLATION_LANGUAGES: LanguageCode[] = [
  'hi', 'gu', 'mr', 'bn', 'pa', 'ta', 'te', 'kn', 'ml', 'or', 'as', 'ur',
  'ne', 'sd', 'ks', 'mai', 'doi', 'sat', 'brx', 'kon', 'lus', 'en',
];
