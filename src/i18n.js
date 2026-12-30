// Everything a patient reads. To add a language: copy a block, translate it, add its name to LANGS.
export const LANGS = { en: 'English', te: 'తెలుగు', hi: 'हिन्दी' }

const en = {
  now: 'Now serving', yours: 'Your token', take: 'Take a token', again: 'Take a new token',
  waiting: (n) => (n ? `${n} waiting` : 'No one is waiting'),
  ahead: (n) => (n ? `${n} ahead of you` : 'You’re next'),
  soon: 'Any moment now', mins: (m) => `About ${m} min`, hours: (h, m) => `About ${h} hr${m ? ` ${m} min` : ''}`,
  paused: 'On a short break. You keep your place.', notStarted: 'Reception hasn’t started yet',
  note: 'No app, no sign-up. We keep only your token number.', keepOpen: 'Keep this page open. It rings when it’s your turn.',
  leave: 'Leave the queue', leaveSure: 'Leave the queue and give up your place?', left: 'You’ve left the queue',
  turn: 'It’s your turn. Please go in.', missed: 'We called you, but you weren’t there.', missedHow: 'Tell reception you’re here. They’ll put you back in the queue.',
  done: 'All done. Take care.', scan: 'Scan to take a token', break: 'On a short break', you: 'You', language: 'Language',
  full: 'The queue is full right now. Please ask at reception.', closed: 'This queue isn’t open any more.', offline: 'Couldn’t reach the queue. Check your internet and try again.',
  call: (n) => `Token ${n}, please come in.`, alert: 'Alert me when it’s my turn',
  alertOn: 'Alerts are on. You can close this page. We delete the alert details when your visit ends.', alertHow: 'On an iPhone, tap Share, then Add to Home Screen. Open Next Please from there and tap the alert button again.',
  alertBlocked: 'Alerts are blocked in your browser settings. Keep this page open and it will ring.', alertFailed: 'Couldn’t turn on alerts. Keep this page open and it will ring.',
  pay: (fee) => (fee ? `Pay ${fee} by UPI` : 'Pay by UPI'), payTo: (name, upi) => `Goes straight to ${name} (${upi}). Reception marks it paid once it arrives.`,
  paid: 'Reception has your payment. Thank you.',
}
const te = {
  now: 'ఇప్పుడు పిలిచిన టోకెన్', yours: 'మీ టోకెన్', take: 'టోకెన్ తీసుకోండి', again: 'కొత్త టోకెన్ తీసుకోండి',
  waiting: (n) => (n === 0 ? 'ఎవరూ ఎదురుచూడటం లేదు' : n === 1 ? 'ఒకరు ఎదురుచూస్తున్నారు' : `${n} మంది ఎదురుచూస్తున్నారు`),
  ahead: (n) => (n === 0 ? 'తర్వాత మీరే' : n === 1 ? 'మీ ముందు ఒకరు ఉన్నారు' : `మీ ముందు ${n} మంది ఉన్నారు`),
  soon: 'కాసేపట్లో మీ వంతు', mins: (m) => `సుమారు ${m} నిమిషాలు`, hours: (h, m) => `సుమారు ${h} ${h === 1 ? 'గంట' : 'గంటలు'}${m ? ` ${m} నిమిషాలు` : ''}`,
  paused: 'చిన్న విరామం. మీ స్థానం అలాగే ఉంటుంది.', notStarted: 'రిసెప్షన్ ఇంకా మొదలవలేదు',
  note: 'యాప్ అవసరం లేదు, రిజిస్ట్రేషన్ అవసరం లేదు. మీ టోకెన్ నంబర్ మాత్రమే ఉంచుతాం.', keepOpen: 'ఈ పేజీని తెరిచి ఉంచండి. మీ వంతు రాగానే మోగుతుంది.',
  leave: 'క్యూ నుండి తప్పుకోండి', leaveSure: 'క్యూ నుండి తప్పుకోవాలా? మీ స్థానం పోతుంది.', left: 'మీరు క్యూ నుండి తప్పుకున్నారు',
  turn: 'మీ వంతు వచ్చింది. దయచేసి లోపలికి వెళ్లండి.', missed: 'మిమ్మల్ని పిలిచాం, కానీ మీరు లేరు.', missedHow: 'మీరు వచ్చారని రిసెప్షన్‌లో చెప్పండి. మిమ్మల్ని మళ్లీ క్యూలో చేరుస్తారు.',
  done: 'పూర్తయింది. ఆరోగ్యం జాగ్రత్త.', scan: 'టోకెన్ కోసం స్కాన్ చేయండి', break: 'చిన్న విరామం', you: 'మీరు', language: 'భాష',
  full: 'ప్రస్తుతం క్యూ నిండిపోయింది. దయచేసి రిసెప్షన్‌లో అడగండి.', closed: 'ఈ క్యూ ఇప్పుడు అందుబాటులో లేదు.', offline: 'క్యూకు కనెక్ట్ కాలేకపోయాం. ఇంటర్నెట్ చూసి మళ్లీ ప్రయత్నించండి.',
  call: (n) => `టోకెన్ నంబర్ ${n}, దయచేసి లోపలికి రండి.`, alert: 'నా వంతు రాగానే తెలియజేయండి',
  alertOn: 'అలర్ట్ ఆన్‌లో ఉంది. ఈ పేజీని మూసేయవచ్చు. మీ పని పూర్తయ్యాక అలర్ట్ వివరాలు తొలగిస్తాం.', alertHow: 'ఐఫోన్‌లో Share నొక్కి, Add to Home Screen ఎంచుకోండి. అక్కడి నుండి Next Please తెరిచి, అలర్ట్ బటన్‌ను మళ్లీ నొక్కండి.',
  alertBlocked: 'మీ బ్రౌజర్ సెట్టింగ్స్‌లో అలర్ట్‌లు ఆపేసి ఉన్నాయి. ఈ పేజీని తెరిచి ఉంచితే మోగుతుంది.', alertFailed: 'అలర్ట్ ఆన్ కాలేదు. ఈ పేజీని తెరిచి ఉంచితే మోగుతుంది.',
  pay: (fee) => (fee ? `UPI ద్వారా ${fee} చెల్లించండి` : 'UPI ద్వారా చెల్లించండి'), payTo: (name, upi) => `డబ్బు నేరుగా ${name} (${upi})కు వెళ్తుంది. అందిన తర్వాత రిసెప్షన్ నమోదు చేస్తుంది.`,
  paid: 'మీ చెల్లింపు రిసెప్షన్‌కు అందింది. ధన్యవాదాలు.',
}
const hi = {
  now: 'अभी का टोकन', yours: 'आपका टोकन', take: 'टोकन लें', again: 'नया टोकन लें',
  waiting: (n) => (n === 0 ? 'कोई इंतज़ार में नहीं है' : n === 1 ? '1 व्यक्ति इंतज़ार में है' : `${n} लोग इंतज़ार में हैं`),
  ahead: (n) => (n === 0 ? 'अगली बारी आपकी है' : n === 1 ? 'आपसे पहले 1 व्यक्ति है' : `आपसे पहले ${n} लोग हैं`),
  soon: 'बस थोड़ी देर में', mins: (m) => `लगभग ${m} मिनट`, hours: (h, m) => `लगभग ${h} ${h === 1 ? 'घंटा' : 'घंटे'}${m ? ` ${m} मिनट` : ''}`,
  paused: 'थोड़ा ब्रेक है। आपकी जगह बनी रहेगी।', notStarted: 'रिसेप्शन अभी शुरू नहीं हुआ है',
  note: 'न ऐप चाहिए, न रजिस्ट्रेशन। हम सिर्फ़ आपका टोकन नंबर रखते हैं।', keepOpen: 'यह पेज खुला रखें। आपकी बारी आते ही घंटी बजेगी।',
  leave: 'कतार छोड़ें', leaveSure: 'कतार छोड़नी है? आपकी जगह चली जाएगी।', left: 'आपने कतार छोड़ दी है',
  turn: 'आपकी बारी आ गई। कृपया अंदर जाएँ।', missed: 'आपको बुलाया गया था, पर आप वहाँ नहीं थे।', missedHow: 'रिसेप्शन पर बताएँ कि आप आ गए हैं। वे आपको फिर कतार में जोड़ देंगे।',
  done: 'हो गया। अपना ध्यान रखें।', scan: 'टोकन के लिए स्कैन करें', break: 'थोड़ा ब्रेक', you: 'आप', language: 'भाषा',
  full: 'अभी कतार भरी हुई है। कृपया रिसेप्शन पर पूछें।', closed: 'यह कतार अब खुली नहीं है।', offline: 'कतार से जुड़ नहीं पाए। इंटरनेट देखकर फिर कोशिश करें।',
  call: (n) => `टोकन नंबर ${n}, कृपया अंदर आइए।`, alert: 'मेरी बारी आने पर बताएँ',
  alertOn: 'अलर्ट चालू है। आप यह पेज बंद कर सकते हैं। काम पूरा होने पर हम अलर्ट की जानकारी हटा देते हैं।', alertHow: 'iPhone पर Share दबाएँ, फिर Add to Home Screen चुनें। वहाँ से Next Please खोलकर अलर्ट का बटन फिर दबाएँ।',
  alertBlocked: 'आपके ब्राउज़र की सेटिंग में अलर्ट बंद हैं। यह पेज खुला रखें, घंटी बजेगी।', alertFailed: 'अलर्ट चालू नहीं हो पाया। यह पेज खुला रखें, घंटी बजेगी।',
  pay: (fee) => (fee ? `UPI से ${fee} दें` : 'UPI से भुगतान करें'), payTo: (name, upi) => `पैसे सीधे ${name} (${upi}) को जाते हैं। मिलने पर रिसेप्शन इसे दर्ज करेगा।`,
  paid: 'आपका भुगतान रिसेप्शन को मिल गया। धन्यवाद।',
}
export const TEXT = { en, te, hi }

export function pickLang(saved, wanted = []) {
  if (TEXT[saved]) return saved
  return wanted.map((l) => l.slice(0, 2)).find((l) => TEXT[l]) || 'en'
}
