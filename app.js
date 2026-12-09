"use strict";
/* VoiceSaathi v3 — voice-first phone helper for blind, illiterate and
   no-hands users. The AI finds, fills, searches and compares; the user
   only speaks and approves. Every button does something real in the demo.
   Backend APIs are used when available; a local fallback parser + sample
   catalogue keep the demo complete even if the backend is unreachable. */

const $ = (id) => document.getElementById(id);
const API = ""; // same origin; nginx proxies /api to the Java backend

const state = {
  lang: localStorage.getItem("vs-lang") || "hi",
  rate: parseFloat(localStorage.getItem("vs-rate") || "1"),
  contacts: JSON.parse(localStorage.getItem("vs-contacts") || "null") || [
    { name: "Mummy", phone: "" },
    { name: "Papa", phone: "" },
    { name: "Sister", phone: "" },
  ],
  history: JSON.parse(localStorage.getItem("vs-history") || "[]"),
  pending: null,        // {type:'message', contact, message} | {type:'order', platform...}
  compareData: null,
  youtubeResults: [],
  listening: false,
  lastSpoken: "",
};

/* ------------------------------------------------------------ i18n */
const I18N = {
  hi: {
    eyebrow: "NovaStark Hacks 2026 · Open Innovation",
    tagline: "Phone chalana nahi padega. Sirf bolna padega.",
    speak: "Boliye",
    example: "Example: “Mummy ko bolo, kal bazaar jaunga.”",
    safety: "Har kaam se pehle VoiceSaathi poochega. PIN ya OTP kabhi nahi mangega.",
    demoMsg: "Message bhejo", demoGrocery: "Samaan + daam compare", demoYt: "YouTube gaana",
    demoUpdate: "Aaj ka update", demoResearch: "Jankari poochho", demoHistory: "Pichla kaam",
    typeInstead: "Bol nahi sakte? Yahan likhiye (optional)", understand: "Samjho",
    approvalNeeded: "Approval zaroori hai", yes: "Haan, kar do", no: "Nahi",
    voiceYesNo: "Bolkar haan / nahi kahiye",
    compareEyebrow: "Universal Price Comparison",
    sampleNote: "Demo ke sample daam hain. Asli app me live daam aayenge, sheher ke hisaab se badal sakte hain.",
    cancelOrder: "Order mat karo", cartEyebrow: "Cart ready hai",
    payNote: "Payment par naam aur rakam bolkar sunaya jayega. Aakhri step aapke fingerprint / face se hoga, ya cash on delivery. PIN bolkar kabhi nahi.",
    yesOrder: "Haan, order karo",
    ytHint: "Number boliye — “ek wala”, “do wala” — ya tap kijiye.",
    ytVoice: "Bolkar number chuno", cancel: "Band karo",
    researchEyebrow: "Jankari · source ke saath", sources: "Source",
    sampleNote2: "Demo ka sample jawab hai. Asli app me live source se jawab aayega.",
    listenAgain: "Phir se suno", done: "Theek hai",
    updateEyebrow: "Roz ka update",
    sampleNote3: "Demo ka sample update hai. Asli app me aapke exam, kaam aur sheher ka asli update aayega.",
    backHome: "Wapas boliye",
    contactsEyebrow: "Apne log", contactsTitle: "Naam search nahi karna padega",
    contactsText: "VoiceSaathi naam sunkar khud dhundh lega. Demo me Mummy, Papa, Sister pehle se hain. Asli number jodna ho to phone ki contact list se chuno — type karna zaroori nahi.",
    pickContact: "Phone ki contact list se chuno",
    historyTitle: "Pichla kaam", historyClear: "History saaf karo",
    settingsTitle: "Settings", largeText: "Bade akshar", voiceSpeed: "Bolne ki speed",
    language: "Bhasha / Language", testVoice: "Awaaz test karo",
    footer: "VoiceSaathi v2 · Web prototype demo. Asli phone me ye Android accessibility se har app ke andar haath-free kaam karega.",
  },
  en: {
    eyebrow: "NovaStark Hacks 2026 · Open Innovation",
    tagline: "No need to operate the phone. Just speak.",
    speak: "Speak",
    example: "Example: “Tell Mummy, I will go to the market tomorrow.”",
    safety: "VoiceSaathi asks before every action. It never asks for PIN or OTP.",
    demoMsg: "Send a message", demoGrocery: "Groceries + price compare", demoYt: "YouTube song",
    demoUpdate: "Today's update", demoResearch: "Ask for information", demoHistory: "Past actions",
    typeInstead: "Cannot speak? Type here (optional)", understand: "Understand",
    approvalNeeded: "Approval required", yes: "Yes, do it", no: "No",
    voiceYesNo: "Say yes / no by voice",
    compareEyebrow: "Universal Price Comparison",
    sampleNote: "Sample demo prices. The real app will show live prices, which vary by city.",
    cancelOrder: "Do not order", cartEyebrow: "Cart is ready",
    payNote: "At payment, the name and amount are read aloud. The last step is your fingerprint / face, or cash on delivery. Never a spoken PIN.",
    yesOrder: "Yes, place order",
    ytHint: "Say a number — “first one”, “second one” — or tap.",
    ytVoice: "Pick a number by voice", cancel: "Close",
    researchEyebrow: "Information · with sources", sources: "Sources",
    sampleNote2: "Sample demo answer. The real app answers from live sources.",
    listenAgain: "Listen again", done: "Okay",
    updateEyebrow: "Daily update",
    sampleNote3: "Sample demo update. The real app gives your real exam, work and city update.",
    backHome: "Speak again",
    contactsEyebrow: "Your people", contactsTitle: "No searching names",
    contactsText: "VoiceSaathi finds the person by name itself. Mummy, Papa and Sister are preloaded for the demo. To add a real number, pick from the phone contact list — typing is never required.",
    pickContact: "Pick from phone contacts",
    historyTitle: "Past actions", historyClear: "Clear history",
    settingsTitle: "Settings", largeText: "Large text", voiceSpeed: "Voice speed",
    language: "Language / Bhasha", testVoice: "Test voice",
    footer: "VoiceSaathi v2 · Web prototype demo. On a real phone this works hands-free inside every app via Android accessibility.",
  },
};

function applyLanguage() {
  const dict = I18N[state.lang] || I18N.hi;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (dict[key]) el.textContent = dict[key];
  });
  document.documentElement.lang = state.lang;
}

/* ------------------------------------------------------------ speech out */
function speak(text) {
  state.lastSpoken = text;
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = state.lang === "en" ? "en-IN" : "hi-IN";
  u.rate = state.rate;
  const voices = window.speechSynthesis.getVoices();
  const match = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(u.lang.slice(0, 2)));
  if (match) u.voice = match;
  window.speechSynthesis.speak(u);
}

/* ------------------------------------------------------------ speech in */
function listen(onResult, promptText) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    setStatus("Is browser me voice input nahi hai",
      "Neeche demo button dabaiye, ya likhkar command dijiye. Chrome me voice chalega.");
    speak("Is browser me voice input nahi hai. Demo button dabaiye.");
    return;
  }
  if (state.listening) return;
  const rec = new SR();
  rec.lang = state.lang === "en" ? "en-IN" : "hi-IN";
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  state.listening = true;
  $("micButton").classList.add("listening");
  setStatus("Sun raha hun…", promptText || "Boliye, main sun raha hun.");
  rec.onresult = (e) => {
    const text = e.results[0][0].transcript.trim();
    cleanup();
    if (text) onResult(text);
  };
  rec.onerror = () => {
    cleanup();
    setStatus("Awaaz saaf nahi aayi", "Phir se mic dabakar boliye, ya demo button dabaiye.");
    speak("Awaaz saaf nahi aayi. Phir se boliye.");
  };
  rec.onend = cleanup;
  function cleanup() {
    state.listening = false;
    $("micButton").classList.remove("listening");
  }
  try { rec.start(); } catch (_) { cleanup(); }
}

function setStatus(title, text) {
  $("statusTitle").textContent = title;
  $("statusText").textContent = text;
}

function showOnly(id) {
  ["approvalCard", "compareCard", "cartCard", "youtubeCard", "researchCard", "updateCard", "doneCard", "tripCard", "billsCard", "fixCard", "familyCard", "callCard"]
    .forEach((c) => $(c).classList.toggle("hidden", c !== id));
  if (id) $(id).scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ------------------------------------------------------------ history */
function addHistory(action, status) {
  const entry = {
    action, status: status || "done",
    time: new Date().toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }),
  };
  state.history.unshift(entry);
  localStorage.setItem("vs-history", JSON.stringify(state.history.slice(0, 50)));
  renderHistory();
  fetch(API + "/api/history", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, status: entry.status }),
  }).catch(() => {});
}

function renderHistory() {
  const list = $("historyList");
  list.innerHTML = "";
  if (!state.history.length) {
    list.innerHTML = "<li>Abhi koi kaam nahi hua. Mic dabakar boliye.</li>";
    return;
  }
  state.history.slice(0, 20).forEach((h) => {
    const li = document.createElement("li");
    li.textContent = (h.status === "done" ? "✅ " : h.status === "cancelled" ? "❌ " : "ℹ️ ") + h.action;
    const t = document.createElement("span");
    t.className = "time"; t.textContent = h.time;
    li.appendChild(t);
    list.appendChild(li);
  });
}

/* ------------------------------------------------------------ contacts */
function renderContacts() {
  const list = $("contactsList");
  list.innerHTML = "";
  state.contacts.forEach((c) => {
    const li = document.createElement("li");
    li.textContent = "👤 " + c.name + (c.phone ? " · " + c.phone : " · demo contact");
    list.appendChild(li);
  });
}

async function pickContacts() {
  if (!("contacts" in navigator) || !("ContactsManager" in window)) {
    $("pickNote").textContent =
      "Is browser me contact picker nahi hai (Android Chrome me chalta hai). Demo contacts Mummy, Papa, Sister pehle se ready hain — bas naam boliye.";
    speak("Demo contacts ready hain. Bas naam boliye, jaise Mummy ko bolo.");
    return;
  }
  try {
    const picked = await navigator.contacts.select(["name", "tel"], { multiple: true });
    picked.forEach((p) => {
      const name = (p.name && p.name[0]) || "Contact";
      const phone = (p.tel && p.tel[0]) || "";
      if (!state.contacts.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
        state.contacts.push({ name, phone });
      }
    });
    localStorage.setItem("vs-contacts", JSON.stringify(state.contacts));
    renderContacts();
    $("pickNote").textContent = picked.length + " contact jud gaye. Ab naam bolkar message bhej sakte hain.";
    speak(picked.length + " contact jud gaye.");
  } catch (_) {
    $("pickNote").textContent = "Contact chuna nahi gaya. Demo contacts se kaam chalega.";
  }
}

function findContact(name) {
  return state.contacts.find((c) => c.name.toLowerCase() === String(name).toLowerCase())
    || { name, phone: "" };
}

/* ------------------------------------------------------------ API + fallback */
async function apiJson(path, options) {
  const res = await fetch(API + path, options);
  if (!res.ok) throw new Error("API " + res.status);
  return res.json();
}

const GROCERY_WORDS = {
  doodh: "doodh", milk: "doodh", "दूध": "doodh", bread: "bread", "ब्रेड": "bread",
  anda: "anda", ande: "anda", egg: "anda", "अंडा": "anda",
  aalu: "aalu", aloo: "aalu", potato: "aalu", "आलू": "aalu",
  tamatar: "tamatar", tomato: "tamatar", "टमाटर": "tamatar",
  pyaaz: "pyaaz", pyaz: "pyaaz", onion: "pyaaz", "प्याज": "pyaaz",
  atta: "atta", "आटा": "atta", chawal: "chawal", rice: "chawal", "चावल": "chawal",
  chini: "chini", sugar: "chini", "चीनी": "chini", chai: "chai patti", "चाय": "chai patti",
  namak: "namak", salt: "namak", "नमक": "namak", tel: "tel", oil: "tel", "तेल": "tel",
  sabzi: "sabzi", "सब्जी": "sabzi", kela: "kela", banana: "kela", "केला": "kela",
  seb: "seb", apple: "seb", "सेब": "seb", dahi: "dahi", curd: "dahi", "दही": "dahi",
  paneer: "paneer", "पनीर": "paneer", biscuit: "biscuit", "बिस्कुट": "biscuit",
  maggi: "maggi", "मैगी": "maggi", dal: "dal", "दाल": "dal",
};
const CONTACT_WORDS = {
  mummy: "Mummy", maa: "Mummy", "मम्मी": "Mummy", "माँ": "Mummy", "मां": "Mummy",
  papa: "Papa", "पापा": "Papa", sister: "Sister", behen: "Sister", "बहन": "Sister",
  bhai: "Bhai", "भाई": "Bhai", dost: "Dost",
};

/* Local mirror of the backend parser — generic: ANY command gets an answer. */
const cap=(t)=>t?t.charAt(0).toUpperCase()+t.slice(1):t;
function cleanName(n){return cap(String(n||"").replace(/^(please|zara|jaldi|bhai|arre)\s+/i,"").replace(/\s+(ko|se|par|pe)$/i,"").trim());}
function localParse(raw) {
  const text = raw.trim();
  const lower = " " + text.toLowerCase() + " ";
  const has = (...ws) => ws.some((w) => lower.includes(w) || text.includes(w));
  const R=(intent,extra={})=>Object.assign({intent},extra);

  // stop / repeat / small talk first
  if (/^(band karo|ruko|stop|chup|बंद करो|रुको|चुप)/i.test(text) || has(" band karo "," ruk jao "))
    return R("stop",{spoken:"Theek hai, ruk gaya."});
  if (has("phir se bolo","dobara bolo","repeat","फिर से बोलो","दोबारा बोलो"))
    return R("repeat",{spoken:"Phir se suna raha hun."});
  if (/^(namaste|hello|hi|hey|namaskar|नमस्ते|हैलो|हेलो)\b/i.test(text))
    return R("smalltalk",{answer:"Namaste! Main VoiceSaathi hun. Aap boliye — message bhejna hai, samaan mangwana hai, gaana lagana hai, ya kuch poochhna hai?",spoken:"Namaste! Main VoiceSaathi hun. Boliye, kya kaam hai?"});
  if (has("tum kaun ho","aap kaun ho","tera naam","tumhara naam","तुम कौन हो","तुम्हारा नाम"))
    return R("smalltalk",{answer:"Main VoiceSaathi hun — aapka awaaz wala saathi. Jo log phone nahi chala sakte, unke liye main bolne se message, shopping, bill, trip, call sab kaam karta hun. Har kaam se pehle aapka Haan mangta hun.",spoken:"Main VoiceSaathi hun, aapka awaaz wala saathi. Boliye, kya karna hai?"});
  if (has("joke sunao","joke batao","hasao","चुटकुला","जोक सुनाओ"))
    return R("smalltalk",{answer:"Ek aadmi doctor ke paas gaya, bola: Doctor sahab, mujhe bhoolne ki bimari hai. Doctor ne poocha: Kab se hai? Aadmi bola: Kya kab se hai?",spoken:"Doctor sahab, mujhe bhoolne ki bimari hai. Kab se hai? Kya kab se hai!"});
  if (has("shukriya","dhanyavaad","thank you","thanks","शुक्रिया","धन्यवाद"))
    return R("smalltalk",{answer:"Koi baat nahi! Aur kuch kaam ho to bas bol dijiye.",spoken:"Koi baat nahi. Aur kuch bolna hai to mic dabaiye."});
  if (has("kya kar sakte ho","kya kya kar","madad karo","help","क्या कर सकते हो"))
    return R("smalltalk",{answer:"Main ye sab kar sakta hun: kisi ko bhi message, koi bhi samaan sabse sasta dhundh kar order, YouTube gaana/video, flight-hotel-cab trip plan, saare bill, phone problem fix, number dhundh kar call, paisa bhejna taiyaar karna, mausam, samay, aur koi bhi sawal ka jawab. Bas boliye.",spoken:"Message, shopping, gaana, trip, bill, call, mausam, koi bhi sawal — bas boliye."});

  // emergency
  if (has("madad chahiye","emergency","sos","bachao","tabiyat kharab","मदद चाहिए","बचाओ","एमरजेंसी"))
    return R("sos",{spoken:"Ghabraiye mat. Main aapke apne ko call karne ko taiyaar hun. Haan boliye, call lagegi."});
  // family remote
  if (has("mummy ke phone","mummy ke mobile","aadhaar ki photo","aadhar ki photo","मम्मी के फोन","आधार की फोटो"))
    return R("family",{spoken:"Mummy ke phone par permission mang raha hun. Bina Mummy ke Haan ke kuch nahi hoga."});
  // time/date
  if (has("kitne baje","samay kya","time kya","aaj kya date","aaj ki date","aaj kaun sa din","कितने बजे","आज क्या तारीख","समय क्या"))
    return R("time",{spoken:"Samay bata raha hun."});
  // weather
  if (has("mausam","weather","barish hogi","garmi kitni","thand kitni","मौसम","बारिश होगी"))
    return R("weather",{spoken:"Mausam check kar raha hun."});
  // payment: name ko amount rupaye bhejo
  let m=text.match(/(.+?)\s+ko\s+([\d,]+)\s*(rupaye|rupay|rs\.?|₹|रुपये|रुपए)?\s*(bhejo|bhej do|pay karo|de do|transfer karo|भेजो|भेज दो)/i)
       || text.match(/(.+?)\s+को\s+([\d,]+)\s*(रुपये|रुपए)?\s*(भेजो|भेज दो|दे दो)/);
  if (m) { const who=cleanName(m[1].replace(/.*?(?:^|\s)(?=[A-Za-z\u0900-\u097F]+$)/,""))||cleanName(m[1]); const amt=m[2].replace(/,/g,"");
    return R("payment",{contact:who,amount:amt,spoken:who+" ko "+amt+" rupaye bhejne ko taiyaar kar raha hun. Pehle naam aur rakam suniye, phir Haan boliye."}); }
  if (has("paisa bhejo","paise bhejo","payment karo","upi karo","पैसे भेजो"))
    return R("payment",{contact:"",amount:"",spoken:"Kisko aur kitne rupaye bhejne hain, boliye. Jaise: Rahul ko 500 rupaye bhejo."});
  // trip any cities / cab flight hotel
  m=text.match(/([A-Za-z\u0900-\u097F]+)\s+(?:se|से)\s+([A-Za-z\u0900-\u097F]+)\s+(?:jana|jaana|जाना|flight|फ्लाइट|trip|yatra|यात्रा)/i);
  if (m || has("flight","hotel","trip plan","yatra plan","ghumne jana","cab book","taxi book","फ्लाइट","होटल","कैब बुक")) {
    const from=m?cap(m[1]):"Mumbai", to=m?cap(m[2]):"Delhi";
    return R("trip",{from,to,spoken:from+" se "+to+" ka poora plan bana raha hun. Flight, hotel aur cab compare karke teen plan bataunga."});
  }
  // bills any
  if (has("bill","बिल","recharge","रिचार्ज")) {
    let type="sab";
    if (has("bijli","light","बिजली")) type="light"; else if (has("paani","pani","water","पानी")) type="water";
    else if (has("gas","गैस")) type="gas"; else if (has("mobile","recharge","मोबाइल")) type="mobile";
    return R("bills",{billType:type,spoken:"Bill dhundh raha hun. Rakam aur last date bolkar bataunga."});
  }
  // phone fix
  if (has("mobile me problem","phone me problem","theek karo","thik karo","error aa raha","phone kharab","app band ho","slow chal","hang ho","मोबाइल में प्रॉब्लम","ठीक करो","फोन खराब"))
    return R("phonefix",{spoken:"Phone check kar raha hun. Problem dhundh kar easy bhasha me bataunga."});
  // call any target
  m=text.match(/(.+?)\s+(?:ko|को)\s+(?:phone|call|फोन|कॉल)\s*(?:lagao|karo|milao|लगाओ|करो)?/i)
    || text.match(/(.+?)\s+(?:ko call karo|ko phone karo)/i);
  if (m || has("phone lagao","call karo","call lagao","customer care","फोन लगाओ","कॉल करो")) {
    let who=m?cleanName(m[1]):"Customer care";
    who=who.replace(/^(bijli office|बिजली ऑफिस)$/i,"Bijli office");
    if (/customer care/i.test(who)) who="Customer care";
    if (/dukaan|dukan/i.test(who)) who="Dukaan wala";
    if (/bank/i.test(who)) who="Bank customer care";
    return R("callsearch",{query:who,spoken:who+" ka number dhundh raha hun. Confirm karke hi call lagaunga."});
  }
  // reminder/alarm
  if (has("reminder","yaad dilana","yaad dila","alarm lagao","alarm laga","रिमाइंडर","याद दिलाना","अलार्म"))
    return R("reminder",{query:text,spoken:"Reminder laga raha hun. Haan boliye to save kar dunga."});
  // gallery/photo
  if (has("photo dikhao","photo bhejo","tasveer","gallery","फोटो दिखाओ","फोटो भेजो","तस्वीर"))
    return R("gallery",{query:text,spoken:"Photo dhundh raha hun. Milte hi bolkar confirm karunga, bina Haan ke nahi bhejunga."});
  // email/form
  if (has("email","mail bhejo","mail padho","ईमेल","मेल भेजो"))
    return R("email",{query:text,spoken:"Email taiyaar kar raha hun. Bhejne se pehle padhkar sunaunga."});
  if (has("form bharo","form bharna","application bharo","फॉर्म भरो"))
    return R("form",{query:text,spoken:"Form bharne me madad kar raha hun. Har jawab bolkar confirm karunga."});
  // device open
  if (has("torch","flashlight","camera kholo","settings kholo","टॉर्च","कैमरा खोलो","सेटिंग"))
    return R("device",{query:text,spoken:"Theek hai, taiyaar kar raha hun."});
  // update/history
  if (has("aaj ka update","update batao","आज का अपडेट","अपडेट बताओ"))
    return R("update",{spoken:"Aaj ka update suna raha hun."});
  if (has("history","pichla kaam","हिस्ट्री"))
    return R("history",{spoken:"Aapke pichle kaam dikha raha hun."});
  // YouTube generic
  if (has("youtube","you tube","gaana lagao","gana lagao","gaana bajao","video lagao","lecture chalao","यूट्यूब","गाना लगाओ","गाना बजाओ")) {
    let q=text.replace(/youtube par|youtube pe|youtube|you tube|par lagao|pe lagao|lagao|bajao|chalao|gaana|gana|song|video|यूट्यूब पर|यूट्यूब|लगाओ|बजाओ|चलाओ|गाना/gi," ")
      .replace(/\s+(ka|ki|ke)$/i,"").replace(/\s+/g," ").trim();
    if (!q) q="Dilbar Dilbar";
    q=cap(q);
    return R("youtube",{query:q,spoken:"YouTube par "+q+" ke results mil gaye. Kaunsa wala chalau, number boliye ya tap kijiye."});
  }
  // message generic any name
  m=text.match(/^(.+?)\s+(?:ko|को)\s+(?:whatsapp par\s+|whatsapp pe\s+)?(?:bolo|bol do|bata do|keh do|message karo|message bhejo|whatsapp karo|बोलो|बोल दो|बता दो|मैसेज करो|मैसेज भेजो)\s*[:,]?\s*(.*)$/i)
    || text.match(/^(.+?)\s+(?:ko|को)\s+(?:whatsapp|व्हाट्सएप)\s*(?:par|pe|पर)?\s*(?:message|मैसेज)?\s*(?:bhejo|karo|भेजो|करो)?\s*[:,]?\s*(.*)$/i);
  if (m) {
    let who=cleanName(m[1]); let message=(m[2]||"").trim();
    const known=CONTACT_WORDS[who.toLowerCase()]||CONTACT_WORDS[who];
    if (known) who=known;
    if (!message) message="Main thodi der me aa raha hun.";
    message=cap(message);
    return R("message",{contact:who,message,spoken:who+" ko ye message bheju? "+message+" Haan ya nahi boliye."});
  }
  if (has("whatsapp","message bhejo","व्हाट्सएप","मैसेज भेजो")) {
    return R("message",{contact:"Mummy",message:cap(text.replace(/whatsapp|message bhejo|व्हाट्सएप|मैसेज भेजो/gi,"").trim())||"Main thodi der me aa raha hun.",
      spoken:"Kisko bhejna hai naam ke saath boliye, jaise Rahul ko bolo meeting kal hai. Abhi Mummy ko taiyaar kar raha hun."});
  }
  // grocery/shopping generic any item
  const items=[];
  Object.entries(GROCERY_WORDS).forEach(([word,canon])=>{
    const hit=/^[a-z ]+$/.test(word)?lower.includes(" "+word+" ")||lower.includes(" "+word+","):text.includes(word);
    if(hit&&!items.includes(canon))items.push(canon);
  });
  if (has("mangwa","mangao","order karo","order kar do","kharid","chahiye","blinkit","zepto","instamart","bigbasket","amazon","flipkart","grocery","samaan","मंगवा","मंगाओ","ऑर्डर","खरीद","चाहिए","सामान")) {
    let list=items;
    if(!list.length){
      let cleaned=text.toLowerCase()
        .replace(/blinkit|zepto|instamart|bigbasket|amazon|flipkart|se|par|pe|mangwa do|mangwa|mangao|order karo|order kar do|order|kharid do|kharido|kharid|chahiye|le aao|la do|please|zara|मंगवा दो|मंगाओ|ऑर्डर करो|खरीदो|चाहिए/g," ")
        .replace(/\s+/g," ").trim();
      list=cleaned?cleaned.split(/\s+(?:aur|and|और|,)\s+|\s*,\s*/).map(x=>x.trim()).filter(x=>x.length>1):["doodh","bread"];
      if(!list.length)list=["doodh","bread"];
    }
    return R("grocery",{items:list,spoken:list.join(", ")+" ke liye sab apps ke daam compare kar raha hun. Sabse sasta total wala bataunga."});
  }
  if (items.length)
    return R("grocery",{items,spoken:items.join(", ")+" ke daam compare kar raha hun."});
  // any question -> research/search, never dead end
  if (has("kya","kaun","kab","kahan","kaise","kyun","kitna","kitni","batao","bata","meaning","matlab","search","dhundho","?","क्या","कौन","कब","कहाँ","कैसे","क्यों","कितना","बताओ","मतलब"))
    return R("research",{query:text,spoken:"Jankari dhundh raha hun, source ke saath bataunga."});
  // unknown -> graceful search card
  return R("search",{query:text,spoken:"Aapne bola: "+text+". Maine iske liye internet par jankari dhundh di hai. Neeche jawab aur search dono hain."});
}

async function parseCommand(text) {
  try {
    const data = await apiJson("/api/commands/parse", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    return (!data || data.intent === "unknown") ? localParse(text) : data;
  } catch (_) {
    return localParse(text);
  }
}

/* ------------------------------------------------------------ price fallback */
const PLATFORMS = [
  { name: "Blinkit", factor: 1.00, delivery: 25, freeAbove: 199, time: "10 min", rating: 4.5 },
  { name: "Zepto", factor: 0.96, delivery: 19, freeAbove: 149, time: "12 min", rating: 4.4 },
  { name: "Swiggy Instamart", factor: 1.04, delivery: 30, freeAbove: 249, time: "15 min", rating: 4.3 },
  { name: "BigBasket", factor: 0.92, delivery: 40, freeAbove: 500, time: "2 ghante", rating: 4.6 },
  { name: "Amazon", factor: 0.98, delivery: 0, freeAbove: 0, time: "Kal tak", rating: 4.7 },
  { name: "Flipkart", factor: 0.94, delivery: 35, freeAbove: 499, time: "Kal tak", rating: 4.2 },
];
const CATALOG = {
  doodh: [28, "500 ml", 30], bread: [25, "400 g", 30], anda: [84, "12 piece", 96],
  aalu: [32, "1 kg", 40], tamatar: [36, "500 g", 45], pyaaz: [42, "1 kg", 55],
  atta: [245, "5 kg", 290], chawal: [310, "5 kg", 360], chini: [45, "1 kg", 52],
  "chai patti": [135, "250 g", 160], namak: [28, "1 kg", 30], tel: [145, "1 litre", 175],
  sabzi: [60, "1 kg mix", 75], kela: [48, "1 dozen", 60], seb: [160, "1 kg", 200],
  dahi: [35, "400 g", 40], paneer: [95, "200 g", 110], biscuit: [30, "200 g", 35],
  "ice cream": [120, "700 ml", 150], chocolate: [80, "90 g", 90], maggi: [56, "4 pack", 60],
  dal: [140, "1 kg", 165], haldi: [42, "200 g", 50],
};
function localPrices(items) {
  const platforms = PLATFORMS.map((p) => {
    let subtotal = 0, mrpTotal = 0;
    const lines = items.map((item) => {
      const c = CATALOG[item] || [30 + (Math.abs([...item].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7)) % 120), "1 pack", 0];
      const price = Math.max(5, Math.round(c[0] * p.factor));
      const mrp = c[2] || Math.round(c[0] * 1.2);
      subtotal += price; mrpTotal += mrp;
      return { item, pack: c[1], price, mrp };
    });
    const deliveryCharge = (p.freeAbove === 0 || subtotal >= p.freeAbove) ? 0 : p.delivery;
    return {
      platform: p.name, lines, subtotal,
      discount: Math.max(0, mrpTotal - subtotal),
      deliveryCharge, total: subtotal + deliveryCharge,
      deliveryTime: p.time, sellerRating: p.rating,
    };
  });
  const best = platforms.reduce((a, b) => (b.total < a.total ? b : a));
  return {
    sampleData: true, items, platforms,
    bestPlatform: best.platform, bestTotal: best.total,
    spoken: "Sabse sasta total " + best.platform + " par hai, kul " + best.total + " rupaye. Wahi order karu, ya dusra app boliye.",
  };
}

/* ------------------------------------------------------------ flows */
async function handleCommand(rawText) {
  const text = (rawText || "").trim();
  if (!text) return;
  $("commandText").value = text;
  setStatus("Samajh raha hun…", "“" + text + "”");
  const parsed = await parseCommand(text);
  if (parsed.spoken) speak(parsed.spoken);
  switch (parsed.intent) {
    case "message": return showMessageApproval(parsed);
    case "grocery": return showComparison(parsed.items || ["doodh", "bread"]);
    case "youtube": return showYoutube(parsed.query || "Dilbar Dilbar");
    case "research": return showResearch(parsed.query || text);
    case "update": return showUpdate();
    case "trip": return showTrip(parsed);
    case "bills": return showBills(parsed);
    case "phonefix": return showPhoneFix();
    case "family": return showFamily();
    case "callsearch": return showCallSearch(parsed.query || "Bijli office");
    case "payment": return showPayment(parsed);
    case "time": return showTime();
    case "weather": return showWeather();
    case "smalltalk": return showAnswer("VoiceSaathi", parsed.answer || parsed.spoken);
    case "stop":
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      showOnly(null); setStatus("Ruk gaya", "Aur kuch bolna hai to mic dabaiye."); return;
    case "repeat": {
      const last = state.lastSpoken && !/phir se/i.test(state.lastSpoken) ? state.lastSpoken : "Abhi kuch bola nahi gaya. Mic dabakar boliye.";
      showAnswer("Phir se suniye", last); return; }
    case "reminder": return showSimpleApproval("Reminder lagau?", "“" + (parsed.query || text) + "” — samay par main bolkar yaad dila dunga.", "Reminder lag gaya (demo): " + (parsed.query || text));
    case "gallery": return showSimpleApproval("Photo dhundhu?", "Gallery me photo dhundh kar pehle bolkar confirm karunga. Bina aapke Haan ke photo kisi ko nahi bheji jayegi.", "Photo search taiyaar (demo): " + (parsed.query || text));
    case "email": return showSimpleApproval("Email taiyaar karun?", "Email likh kar bhejne se pehle poora padhkar sunaunga. Aapke Haan ke baad hi jayega.", "Email taiyaar (demo): " + (parsed.query || text));
    case "form": return showSimpleApproval("Form bharne me madad karun?", "Har sawal bolkar poochhunga, aapka jawab bharunga, submit se pehle sab padhkar sunaunga.", "Form madad taiyaar (demo): " + (parsed.query || text));
    case "sos": return showSos();
    case "device": return showDevice(parsed.query || text);
    case "search": return showResearch(parsed.query || text, true);
    case "history":
      showOnly(null);
      $("historyCard").scrollIntoView({ behavior: "smooth" });
      setStatus("Pichla kaam", state.history.length
        ? "Aakhri kaam: " + state.history[0].action
        : "Abhi koi kaam nahi hua hai.");
      if (state.history.length) speak("Aakhri kaam: " + state.history[0].action);
      return;
    default:
      return showResearch(text, true);
  }
}

/* ---- message ---- */
function showMessageApproval(parsed) {
  const contact = findContact(parsed.contact || "Mummy");
  state.pending = { type: "message", contact, message: parsed.message || "" };
  $("approvalTitle").textContent = contact.name + " ko message bheju?";
  $("approvalBody").innerHTML = "";
  const who = document.createElement("p");
  who.innerHTML = "<strong>Kisko:</strong> ";
  const known = state.contacts.some((c) => c.name.toLowerCase() === contact.name.toLowerCase());
  who.append(document.createTextNode(contact.name + (contact.phone ? " (" + contact.phone + ")" : known ? " (demo contact)" : " (number saved nahi hai — Haan ke baad WhatsApp me number chunna hoga, ya neeche Apne log se contact jod lo)")));
  const label = document.createElement("label");
  label.textContent = "Message (badalna ho to yahan badlo, bolna hi kaafi hai)";
  const edit = document.createElement("textarea");
  edit.id = "messageEdit"; edit.rows = 3; edit.value = state.pending.message;
  edit.addEventListener("input", () => { state.pending.message = edit.value; });
  $("approvalBody").append(who, label, edit);
  $("approvalHint").textContent =
    "Haan bolne par WhatsApp khulega, message ready milega. Wahan Send dabana hoga — VoiceSaathi chhupkar kuch nahi bhejta.";
  showOnly("approvalCard");
}

function confirmMessage() {
  const p = state.pending;
  if (!p || p.type !== "message") return;
  const phoneDigits = (p.contact.phone || "").replace(/\D/g, "");
  const url = phoneDigits
    ? "https://wa.me/" + (phoneDigits.length === 10 ? "91" + phoneDigits : phoneDigits)
      + "?text=" + encodeURIComponent(p.message)
    : "https://wa.me/?text=" + encodeURIComponent(p.message);
  addHistory(p.contact.name + " ko message ready: " + p.message, "done");
  state.pending = null;
  showDone("Message ready hai",
    p.contact.name + " ke liye WhatsApp kholne ko ready hai. Neeche button dabaiye, phir WhatsApp me Send dabaiye.",
    url, "WhatsApp kholo");
  speak(p.contact.name + " ka message ready hai. WhatsApp kholo button dabaiye, phir Send dabaiye.");
}

/* ---- grocery + comparison ---- */
async function showComparison(items) {
  setStatus("Daam compare kar raha hun…", items.join(", "));
  let data;
  try {
    data = await apiJson("/api/prices?items=" + encodeURIComponent(items.join(",")));
  } catch (_) {
    data = localPrices(items);
  }
  state.compareData = data;
  $("compareTitle").textContent = items.join(", ") + " — sab apps ke daam";
  $("compareSpoken").textContent = data.spoken;
  const list = $("compareList");
  list.innerHTML = "";
  const sorted = [...data.platforms].sort((a, b) => a.total - b.total);
  sorted.forEach((p) => {
    const btn = document.createElement("button");
    btn.className = "platform" + (p.platform === data.bestPlatform ? " best" : "");
    const head = document.createElement("div"); head.className = "head";
    const name = document.createElement("span"); name.className = "name"; name.textContent = p.platform;
    if (p.platform === data.bestPlatform) {
      const badge = document.createElement("span");
      badge.className = "best-badge"; badge.textContent = "SABSE SASTA";
      name.appendChild(badge);
    }
    const total = document.createElement("span"); total.className = "total";
    total.textContent = "₹" + p.total;
    head.append(name, total);
    const meta = document.createElement("div"); meta.className = "meta";
    meta.textContent = "Samaan ₹" + p.subtotal
      + " · Delivery " + (p.deliveryCharge === 0 ? "FREE" : "₹" + p.deliveryCharge)
      + " · Bachat ₹" + p.discount
      + " · " + p.deliveryTime + " me milega · Seller rating " + p.sellerRating + "★";
    const lines = document.createElement("div"); lines.className = "lines";
    p.lines.forEach((l) => {
      const row = document.createElement("div");
      const a = document.createElement("span"); a.textContent = l.item + " (" + l.pack + ")";
      const b = document.createElement("span"); b.textContent = "₹" + l.price;
      row.append(a, b); lines.appendChild(row);
    });
    btn.append(head, meta, lines);
    btn.addEventListener("click", () => showCart(p));
    list.appendChild(btn);
  });
  showOnly("compareCard");
  speak(data.spoken);
}

function showCart(platform) {
  state.pending = { type: "order", platform };
  $("cartTitle").textContent = platform.platform + " se order kar dun?";
  const body = $("cartBody");
  body.innerHTML = "";
  platform.lines.forEach((l) => {
    const row = document.createElement("p");
    row.textContent = "🛒 " + l.item + " (" + l.pack + ") — ₹" + l.price;
    body.appendChild(row);
  });
  const sum = document.createElement("p");
  sum.innerHTML = "<strong>Kul dena hai: ₹" + platform.total + "</strong> (delivery "
    + (platform.deliveryCharge === 0 ? "FREE" : "₹" + platform.deliveryCharge)
    + ", " + platform.deliveryTime + " me milega)";
  body.appendChild(sum);
  showOnly("cartCard");
  speak(platform.platform + " se kul " + platform.total + " rupaye ka order kar dun? "
    + platform.deliveryTime + " me milega. Haan ya nahi boliye.");
}

function confirmOrder() {
  const p = state.pending;
  if (!p || p.type !== "order") return;
  const items = p.platform.lines.map((l) => l.item).join(", ");
  addHistory(p.platform.platform + " se order: " + items + " — ₹" + p.platform.total, "done");
  state.pending = null;
  showDone("Order ho gaya (demo)",
    p.platform.platform + " par " + items + " ka order ready hai, kul ₹" + p.platform.total
    + ". Asli app me payment se pehle naam aur rakam sunaya jayega, aakhri step fingerprint / face ya cash on delivery hoga. PIN kabhi bolkar nahi.",
    null);
  speak("Order ho gaya. " + p.platform.platform + " se " + items + ", kul " + p.platform.total + " rupaye.");
}

/* ---- youtube ---- */
function showYoutube(query) {
  const variants = [
    query + " — Official Video",
    query + " — Audio Song",
    query + " — Live Performance",
  ];
  state.youtubeResults = variants.map((title) => ({
    title,
    url: "https://www.youtube.com/results?search_query=" + encodeURIComponent(title),
  }));
  $("youtubeTitle").textContent = "“" + query + "” — kaunsa wala chalau?";
  const list = $("youtubeList");
  list.innerHTML = "";
  state.youtubeResults.forEach((r, i) => {
    const btn = document.createElement("button");
    btn.className = "yt-result";
    const num = document.createElement("span"); num.className = "num"; num.textContent = i + 1;
    btn.append(num, document.createTextNode(r.title));
    btn.addEventListener("click", () => pickYoutube(i));
    list.appendChild(btn);
  });
  showOnly("youtubeCard");
}

function pickYoutube(index) {
  const r = state.youtubeResults[index];
  if (!r) return;
  state.pending = { type: "youtube", result: r };
  $("approvalTitle").textContent = "Ye chalau?";
  $("approvalBody").innerHTML = "";
  const p = document.createElement("p"); p.className = "spoken"; p.textContent = "▶️ " + r.title;
  $("approvalBody").appendChild(p);
  $("approvalHint").textContent = "Haan bolne par YouTube khulega. Wahan video par tap karte hi gaana bajega.";
  showOnly("approvalCard");
  speak(r.title + " chalau? Haan ya nahi boliye.");
}

function confirmYoutube() {
  const p = state.pending;
  if (!p || p.type !== "youtube") return;
  addHistory("YouTube: " + p.result.title, "done");
  state.pending = null;
  showDone("YouTube ready hai", p.result.title + " kholne ko ready hai. Neeche button dabaiye.",
    p.result.url, "YouTube kholo");
  speak("YouTube ready hai. Button dabaiye, gaana bajega.");
}

/* ---- research ---- */
const LOCAL_RESEARCH = (q) => {
  const lower = q.toLowerCase();
  if (lower.includes("mausam") || lower.includes("weather") || lower.includes("barish"))
    return { answer: "Mausam ki sahi jankari IMD ki website par milti hai. Demo me ye sample jawab hai; asli app me aapke sheher ka live mausam bolkar sunaya jayega.",
      sources: [{ title: "IMD Mausam", url: "https://mausam.imd.gov.in" }] };
  if (lower.includes("train") || lower.includes("rail"))
    return { answer: "Train ki live jankari ke liye NTES app ya enquiry number 139 sabse sahi hai. Demo me ye sample jawab hai.",
      sources: [{ title: "Indian Railways NTES", url: "https://enquiry.indianrail.gov.in" }] };
  if (lower.includes("exam") || lower.includes("result"))
    return { answer: "Exam aur result ki official jankari board ya university ki website par aati hai. Demo me ye sample jawab hai.",
      sources: [{ title: "National Testing Agency", url: "https://nta.ac.in" }] };
  return { answer: "Aapne poocha: " + q + ". Demo me ye sample jawab hai, source neeche diye hain. Asli app me jawab live source se aayega aur source bolkar bhi sunaya jayega.",
    sources: [{ title: "Wikipedia", url: "https://hi.wikipedia.org" },
      { title: "Google Search", url: "https://www.google.com/search?q=" + encodeURIComponent(q) }] };
};

async function wikiSummary(query) {
  const clean = query.replace(/kya hai|kaun hai|kab hai|kahan hai|kaise|kyun|batao|bata|meaning|matlab|search karo|dhundho|क्या है|कौन है|कब है|बताओ|\?/gi, " ")
    .replace(/\s+/g, " ").trim() || query;
  for (const lang of ["hi", "en"]) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 6000);
      const res = await fetch("https://" + lang + ".wikipedia.org/api/rest_v1/page/summary/"
        + encodeURIComponent(clean.replace(/\s+/g, "_")), { signal: ctrl.signal });
      clearTimeout(t);
      if (!res.ok) continue;
      const d = await res.json();
      if (d && d.extract) return {
        answer: d.extract,
        sources: [{ title: "Wikipedia — " + (d.title || clean),
          url: (d.content_urls && d.content_urls.desktop && d.content_urls.desktop.page)
            || ("https://" + lang + ".wikipedia.org/wiki/" + encodeURIComponent(clean)) },
          { title: "Google par aur dekho", url: "https://www.google.com/search?q=" + encodeURIComponent(query) }],
        live: true,
      };
    } catch (_) { /* try next */ }
  }
  return null;
}

async function showResearch(query, isSearch) {
  setStatus("Jankari dhundh raha hun…", query);
  let data = await wikiSummary(query);
  if (!data) {
    try { data = await apiJson("/api/research?q=" + encodeURIComponent(query)); }
    catch (_) { data = null; }
    if (data && /sample jawab/i.test(data.answer || "")) data = null;
  }
  if (!data) data = {
    answer: "Aapne poocha: " + query + ". Iska seedha jawab yahan nahi mila, lekin maine internet search taiyaar kar di hai. Neeche Google wala link dabaiye, jawab khul jayega. Chaaho to sawal dusre shabdon me boliye, main phir dhundhunga.",
    sources: [{ title: "Google par jawab dekho: " + query, url: "https://www.google.com/search?q=" + encodeURIComponent(query) },
      { title: "YouTube par video dekho", url: "https://www.youtube.com/results?search_query=" + encodeURIComponent(query) }],
  };
  $("researchTitle").textContent = query;
  $("researchAnswer").textContent = data.answer;
  const list = $("researchSources");
  list.innerHTML = "";
  (data.sources || []).forEach((src) => {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.href = src.url; a.target = "_blank"; a.rel = "noopener"; a.textContent = "🔗 " + src.title;
    li.appendChild(a);
    list.appendChild(li);
  });
  const note = document.querySelector("#researchCard .fineprint");
  if (note) note.textContent = data.live
    ? "Jawab Wikipedia se live aaya hai. Source neeche diya hai."
    : "Jankari internet search se milegi. Source neeche diya hai.";
  showOnly("researchCard");
  addHistory("Jankari poochhi: " + query, "info");
  speak(data.answer.length > 420 ? data.answer.slice(0, 420) : data.answer);
  $("researchSpeak").onclick = () => speak(data.answer);
}

/* ---- generic answer / approval / payment / time / weather / sos / device ---- */
function showAnswer(title, answer) {
  $("researchTitle").textContent = title;
  $("researchAnswer").textContent = answer;
  $("researchSources").innerHTML = "";
  const note = document.querySelector("#researchCard .fineprint");
  if (note) note.textContent = "Aur kuch bolna hai to mic dabaiye — koi bhi sawal ya kaam bol sakte hain.";
  showOnly("researchCard");
  speak(answer);
  $("researchSpeak").onclick = () => speak(answer);
}
function showSimpleApproval(title, bodyText, historyText) {
  $("approvalTitle").textContent = title;
  $("approvalBody").innerHTML = "";
  const p = document.createElement("p"); p.className = "spoken"; p.textContent = bodyText;
  $("approvalBody").appendChild(p);
  $("approvalHint").textContent = "Haan bolne par hi aage badhega. PIN ya OTP kabhi nahi manga jayega.";
  state.pending = { type: "simple", title, historyText };
  showOnly("approvalCard");
  speak(title + " " + bodyText + " Haan ya nahi boliye.");
}
function confirmSimple() {
  const p = state.pending; if (!p || p.type !== "simple") return;
  addHistory(p.historyText, "done"); state.pending = null;
  showDone("Ho gaya (demo)", p.historyText + ". Asli app me ye kaam phone ke andar hoga.", null);
  speak("Ho gaya.");
}
function showPayment(parsed) {
  if (!parsed.contact || !parsed.amount) {
    showAnswer("Paisa bhejna", "Kisko aur kitne rupaye bhejne hain, aise boliye: Rahul ko 500 rupaye bhejo. Main naam aur rakam bolkar sunaunga, aap Haan bologe, phir fingerprint ya face se payment hoga. PIN bolkar kabhi nahi.");
    return;
  }
  $("approvalTitle").textContent = parsed.contact + " ko ₹" + parsed.amount + " bheju?";
  $("approvalBody").innerHTML = "";
  const p = document.createElement("p"); p.className = "spoken";
  p.textContent = "Naam: " + parsed.contact + " · Rakam: ₹" + parsed.amount + " rupaye. Dhyaan se suniye — naam ya rakam galat ho to Nahi boliye.";
  $("approvalBody").appendChild(p);
  $("approvalHint").textContent = "Ye pehla confirm hai. Haan ke baad ek baar phir poochhunga, phir fingerprint / face se payment hoga. PIN ya OTP kabhi nahi manga jayega.";
  state.pending = { type: "payment1", contact: parsed.contact, amount: parsed.amount };
  showOnly("approvalCard");
  speak(parsed.contact + " ko " + parsed.amount + " rupaye bheju? Haan ya nahi boliye.");
}
function confirmPaymentStep() {
  const p = state.pending; if (!p) return;
  if (p.type === "payment1") {
    state.pending = { type: "payment2", contact: p.contact, amount: p.amount };
    $("approvalTitle").textContent = "Pakka? ₹" + p.amount + " " + p.contact + " ko";
    $("approvalBody").innerHTML = "";
    const elp = document.createElement("p"); elp.className = "spoken";
    elp.textContent = "Dusra confirm: " + p.contact + " ko " + p.amount + " rupaye. Haan ke baad fingerprint / face dikhana hoga.";
    $("approvalBody").appendChild(elp);
    speak("Pakka? " + p.contact + " ko " + p.amount + " rupaye. Phir se haan boliye.");
    return;
  }
  if (p.type === "payment2") {
    addHistory("Payment taiyaar (demo): " + p.contact + " ko ₹" + p.amount + " — fingerprint baki", "done");
    state.pending = null;
    showDone("Payment taiyaar hai (demo)",
      p.contact + " ko ₹" + p.amount + " bhejne ko taiyaar hai. Aakhri step aapke fingerprint / face se hoga. PIN ya OTP kabhi nahi manga jayega, aur galat naam par paisa nahi jayega kyunki do baar confirm hua hai.", null);
    speak("Payment taiyaar hai. Fingerprint dikhaiye, paisa chala jayega.");
  }
}
function showTime() {
  const now = new Date();
  const time = now.toLocaleTimeString("hi-IN", { hour: "numeric", minute: "2-digit" });
  const date = now.toLocaleDateString("hi-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const ans = "Abhi samay hai " + time + ". Aaj " + date + " hai.";
  showAnswer("Samay aur date", ans);
  addHistory("Samay poochha: " + time, "info");
}
async function showWeather() {
  setStatus("Mausam check kar raha hun…", "Navi Mumbai");
  let ans = null;
  try {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 6000);
    const res = await fetch("https://api.open-meteo.com/v1/forecast?latitude=19.16&longitude=73.0&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=Asia%2FKolkata", { signal: ctrl.signal });
    clearTimeout(t);
    if (res.ok) {
      const d = await res.json(); const c = d.current || {};
      const codes = {0:"saaf aasman",1:"halke badal",2:"badal",3:"ghane badal",45:"dhundh",51:"halki boonda-baandi",61:"halki barish",63:"barish",65:"tez barish",80:"barish ki bochhar",95:"garaj ke saath barish"};
      ans = "Navi Mumbai me abhi " + Math.round(c.temperature_2m) + " degree hai, " + (codes[c.weather_code] || "mausam normal") +
        ". Hawa me nami " + c.relative_humidity_2m + " percent, hawa ki speed " + Math.round(c.wind_speed_10m) + " kilometre per ghanta. Ye live mausam hai.";
    }
  } catch (_) {}
  if (!ans) ans = "Live mausam abhi nahi mil paya, internet check kijiye. Demo sample: aaj halki barish ho sakti hai, bahar jao to chhata le jana. Asli mausam IMD par bhi dekh sakte hain: mausam.imd.gov.in";
  showAnswer("Aaj ka mausam", ans);
  addHistory("Mausam poochha", "info");
}
function showSos() {
  $("approvalTitle").textContent = "Apne ko call karun?";
  $("approvalBody").innerHTML = "";
  const p = document.createElement("p"); p.className = "spoken";
  p.textContent = "Main Mummy ko call karne ko taiyaar hun aur aapki jagah (location) bhi bhej sakta hun, sirf aapke Haan ke baad. Ye ambulance ka badal nahi hai — bahut zyada takleef ho to 112 par call kijiye.";
  $("approvalBody").appendChild(p);
  $("approvalHint").textContent = "Haan bolte hi call ready hogi.";
  state.pending = { type: "sos" };
  showOnly("approvalCard");
  speak("Ghabraiye mat. Mummy ko call karun? Haan boliye.");
}
function showDevice(query) {
  const q = query.toLowerCase();
  let title = "Phone ka kaam", body = "Taiyaar kar raha hun.", link = null, label = null;
  if (q.includes("torch") || q.includes("flashlight") || query.includes("टॉर्च")) { title = "Torch"; body = "Web demo me torch seedha nahi jalti. Asli Android app me bolte hi torch jal jayegi. Abhi phone ke upar wale panel se Torch dabaiye."; }
  else if (q.includes("camera") || query.includes("कैमरा")) { title = "Camera kholo"; body = "Neeche button dabaiye, camera khul jayega."; link = "intent://camera#Intent;scheme=android-app;end"; label = "📷 Camera kholo"; }
  else { title = "Settings"; body = "Web demo me settings seedha nahi khulti. Asli app me bolte hi khul jayegi. Abhi phone ki Settings app dabaiye."; }
  showDone(title, body, link, label);
  speak(body);
  addHistory("Device kaam: " + query, "info");
}

/* ---- daily update ---- */
const LOCAL_UPDATE = {
  sections: [
    { title: "Exam update", text: "Aaj koi naya form nahi khula. Kal subah 10 baje admit card check karna hai." },
    { title: "Kaam / business", text: "Kal ke 2 order pending hain. Ek customer ka payment aana baki hai, shaam ko yaad dilana hai." },
    { title: "Mausam", text: "Aaj halki barish ho sakti hai. Bahar jao to chhata le jana." },
    { title: "Yaad dilana", text: "Raat ko dawai leni hai, khana khane ke baad." },
  ],
  spoken: "Aaj ka update. Exam: kal subah 10 baje admit card check karna hai. Kaam: 2 order pending hain, ek payment baki hai. Mausam: halki barish ho sakti hai, chhata le jana. Aur raat ko khana khane ke baad dawai leni hai.",
};

async function showUpdate() {
  let data;
  try { data = await apiJson("/api/update"); }
  catch (_) { data = LOCAL_UPDATE; }
  $("updateTitle").textContent = "Aaj ka update" + (data.date ? " · " + data.date : "");
  const list = $("updateList");
  list.innerHTML = "";
  (data.sections || []).forEach((s) => {
    const div = document.createElement("div"); div.className = "update-item";
    const strong = document.createElement("strong"); strong.textContent = s.title;
    div.append(strong, document.createTextNode(s.text));
    list.appendChild(div);
  });
  showOnly("updateCard");
  addHistory("Aaj ka update suna", "info");
  speak(data.spoken);
  $("updateSpeak").onclick = () => speak(data.spoken);
}

/* ---- done / cancel ---- */
function showDone(title, text, url, linkLabel) {
  $("doneTitle").textContent = "✅ " + title;
  $("doneText").textContent = text;
  const link = $("handoffLink");
  if (url) {
    link.href = url;
    link.textContent = linkLabel || "App kholo";
    link.classList.remove("hidden");
  } else {
    link.classList.add("hidden");
  }
  showOnly("doneCard");
  setStatus("Ho gaya", "Aur kuch bolna hai to mic dabaiye.");
}

function cancelPending(what) {
  if (state.pending) addHistory("Cancel kiya: " + what, "cancelled");
  state.pending = null;
  showOnly(null);
  setStatus("Theek hai, nahi kiya", "Aur kuch bolna hai to mic dabaiye.");
  speak("Theek hai, nahi kiya.");
}

function isYes(text) {
  const t = " " + text.toLowerCase() + " ";
  return [" haan ", " han ", " ha ", " yes ", " kar do ", " karo ", " theek hai ", " ok ", " okay ",
    "हाँ", "हां", "कर दो", "ठीक है"].some((w) => t.includes(w) || text.includes(w));
}
function isNo(text) {
  const t = " " + text.toLowerCase() + " ";
  return [" nahi ", " nahin ", " no ", " mat karo ", " band karo ", "नहीं", "मत करो"]
    .some((w) => t.includes(w) || text.includes(w));
}
function pickNumber(text) {
  const t = text.toLowerCase();
  if (/\b(1|ek|first|pehla|pahla)\b/.test(t) || text.includes("एक") || text.includes("पहला")) return 0;
  if (/\b(2|do|second|dusra|doosra)\b/.test(t) || text.includes("दो") || text.includes("दूसरा")) return 1;
  if (/\b(3|teen|third|teesra|tisra)\b/.test(t) || text.includes("तीन") || text.includes("तीसरा")) return 2;
  return -1;
}


/* ============================================================ v3 advanced flows */
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function bigActions(yesLabel, onYes, noLabel, onNo) {
  const wrap = el("div", "actions");
  const y = el("button", "primary big", "✅ " + yesLabel);
  const n = el("button", "danger big", "❌ " + (noLabel || "Nahi"));
  y.addEventListener("click", onYes);
  n.addEventListener("click", onNo);
  wrap.append(y, n);
  return wrap;
}
function voiceYesNo(onYes, onNo) {
  const b = el("button", "secondary wide", "🎙️ Bolkar haan / nahi kahiye");
  b.addEventListener("click", () => listen((text) => {
    if (isYes(text)) onYes();
    else if (isNo(text)) onNo();
    else speak("Haan ya nahi boliye.");
  }, "Haan ya nahi boliye"));
  return b;
}
function stopFlow(what) {
  addHistory("Cancel kiya: " + what, "cancelled");
  showOnly(null);
  setStatus("Theek hai, ruk gaya", "Aur kuch bolna hai to mic dabaiye.");
  speak("Theek hai, ruk gaya. Kuch nahi kiya.");
}

/* ---- 1. TRIP PLAN ---- */
const LOCAL_TRIP = {
  sampleData: true, from: "Mumbai", to: "Delhi",
  plans: [
    { name: "Sabse sasta plan", flight: "IndiGo subah 6:10, seedhi flight", flightPrice: 4299,
      hotel: "Hotel City Stay, station ke paas, 1 raat", hotelPrice: 1499,
      cab: "Airport se hotel cab", cabPrice: 549, total: 6347, note: "Subah jaldi uthna padega, paisa sabse kam lagega." },
    { name: "Tez plan", flight: "Air India dopahar 12:30, seedhi flight", flightPrice: 5899,
      hotel: "Hotel Metro Inn, metro ke paas, 1 raat", hotelPrice: 2199,
      cab: "Airport se hotel cab, turant milegi", cabPrice: 649, total: 8747, note: "Time bachega, hotel bhi acha hai." },
    { name: "Aaram wala plan", flight: "Vistara shaam 5:45, khana shaamil", flightPrice: 7499,
      hotel: "Hotel Grand Plaza, 4 star, nashta shaamil", hotelPrice: 3999,
      cab: "Badi cab, driver airport par khada milega", cabPrice: 899, total: 12397, note: "Sabse aaram, paisa zyada lagega." },
  ],
  spoken: "Teen plan ready hain. Ek wala sabse sasta, kul 6347 rupaye. Do wala tez, 8747 rupaye. Teen wala aaram wala, 12397 rupaye. Kaunsa plan chahiye, number boliye ya tap kijiye.",
};
async function showTrip(parsed) {
  setStatus("Trip plan bana raha hun…", "Flight, hotel, cab compare ho raha hai");
  let data;
  const from = (parsed && parsed.from) || "Mumbai", to = (parsed && parsed.to) || "Delhi";
  if (from === "Mumbai" && to === "Delhi") {
    try { data = await apiJson("/api/trip?from=Mumbai&to=Delhi"); }
    catch (_) { data = LOCAL_TRIP; }
  } else {
    data = JSON.parse(JSON.stringify(LOCAL_TRIP));
    data.from = from; data.to = to;
    data.spoken = from + " se " + to + " ke teen plan ready hain (demo daam). Ek wala sabse sasta kul 6347 rupaye, do wala tez 8747, teen wala aaram wala 12397. Kaunsa plan chahiye, number boliye ya tap kijiye.";
  }
  state.tripData = data;
  $("tripTitle").textContent = data.from + " se " + data.to + " — 3 plan";
  const body = $("tripBody"); body.innerHTML = "";
  body.appendChild(el("p", "spoken", data.spoken));
  data.plans.forEach((plan, i) => {
    const btn = el("button", "platform" + (i === 0 ? " best" : ""));
    const head = el("div", "head");
    const name = el("span", "name", (i + 1) + ". " + plan.name);
    if (i === 0) name.appendChild(el("span", "best-badge", "SABSE SASTA"));
    head.append(name, el("span", "total", "₹" + plan.total));
    const lines = el("div", "lines");
    [["✈️ " + plan.flight, plan.flightPrice], ["🏨 " + plan.hotel, plan.hotelPrice],
     ["🚕 " + plan.cab, plan.cabPrice]].forEach(([label, price]) => {
      const row = el("div"); row.append(el("span", null, label), el("span", null, "₹" + price));
      lines.appendChild(row);
    });
    btn.append(head, el("div", "meta", plan.note), lines);
    btn.addEventListener("click", () => tripApproveStep(plan, 0));
    body.appendChild(btn);
  });
  const voiceBtn = el("button", "secondary wide", "🎙️ Bolkar number chuno — ek, do ya teen wala");
  voiceBtn.addEventListener("click", () => listen((text) => {
    const i = pickNumber(text);
    if (i >= 0 && data.plans[i]) tripApproveStep(data.plans[i], 0);
    else speak("Ek wala, do wala ya teen wala boliye.");
  }, "Ek, do ya teen wala boliye"));
  const cancel = el("button", "danger wide", "Trip plan band karo");
  cancel.addEventListener("click", () => stopFlow("trip plan"));
  body.append(voiceBtn, cancel);
  showOnly("tripCard");
  speak(data.spoken);
}
const TRIP_STEPS = [
  ["flight", "✈️ Flight book kar dun?", (p) => p.flight + ", " + p.flightPrice + " rupaye."],
  ["hotel", "🏨 Hotel book kar dun?", (p) => p.hotel + ", " + p.hotelPrice + " rupaye."],
  ["cab", "🚕 Cab book kar dun?", (p) => p.cab + ", " + p.cabPrice + " rupaye."],
];
function tripApproveStep(plan, step) {
  if (step >= TRIP_STEPS.length) return tripBooked(plan);
  const [key, title, describe] = TRIP_STEPS[step];
  const body = $("tripBody"); body.innerHTML = "";
  body.appendChild(el("p", "eyebrow", plan.name + " · kul ₹" + plan.total + " · step " + (step + 1) + " / 3"));
  body.appendChild(el("h3", null, title));
  body.appendChild(el("p", "spoken", describe(plan)));
  body.appendChild(el("p", "safety", "Har booking se pehle aapka Haan chahiye. Payment par fingerprint / face aapka hoga, PIN kabhi bolkar nahi."));
  const yes = () => {
    addHistory("Trip " + key + " book (demo): " + describe(plan), "done");
    tripApproveStep(plan, step + 1);
  };
  const no = () => stopFlow("trip " + key + " booking");
  body.append(bigActions("Haan, book karo", yes, "Nahi, ruk jao", no), voiceYesNo(yes, no));
  showOnly("tripCard");
  speak(title + " " + describe(plan) + " Haan ya nahi boliye.");
}
function tripBooked(plan) {
  const body = $("tripBody"); body.innerHTML = "";
  body.appendChild(el("div", "okbox", "✅ Poora trip book ho gaya (demo). " + plan.name
    + ", kul ₹" + plan.total + ". Flight, hotel aur cab — teeno ki detail history me save hai."));
  const cancelSim = el("button", "secondary wide", "⚠️ Demo: flight cancel ho gayi to kya hoga?");
  cancelSim.addEventListener("click", () => tripReplacement(plan));
  const done = el("button", "primary wide", "Theek hai");
  done.addEventListener("click", () => { showOnly(null); setStatus("Boliye", "Aur kuch bolna hai to mic dabaiye."); });
  body.append(cancelSim, done);
  showOnly("tripCard");
  speak("Poora trip book ho gaya. Kul " + plan.total + " rupaye. Kuch badle to main dusra option dhundh kar pehle aapse poochunga.");
}
function tripReplacement(plan) {
  const body = $("tripBody"); body.innerHTML = "";
  body.appendChild(el("p", "warn", "⚠️ Aapki flight cancel ho gayi hai (demo). Ghabraiye mat, dusri flight mil gayi hai."));
  body.appendChild(el("p", "spoken", "Dusri flight: Akasa Air, 2 ghante baad, ₹4,799. Hotel aur cab wahi rahenge, sirf time badal jayega. Ye flight book kar dun?"));
  const yes = () => {
    addHistory("Cancel flight ki jagah dusri flight book (demo): Akasa Air ₹4,799", "done");
    const b = $("tripBody"); b.innerHTML = "";
    b.appendChild(el("div", "okbox", "✅ Dusri flight book ho gayi (demo). Hotel aur cab ko naya time bata diya gaya hai."));
    const done = el("button", "primary wide", "Theek hai");
    done.addEventListener("click", () => { showOnly(null); setStatus("Boliye", "Aur kuch bolna hai to mic dabaiye."); });
    b.appendChild(done);
    speak("Dusri flight book ho gayi. Hotel aur cab ko naya time bata diya hai.");
  };
  const no = () => stopFlow("dusri flight booking");
  body.append(bigActions("Haan, ye book karo", yes, "Nahi", no), voiceYesNo(yes, no));
  showOnly("tripCard");
  speak("Flight cancel ho gayi hai, lekin dusri flight mil gayi hai. Akasa Air, 2 ghante baad, 4799 rupaye. Book kar dun? Haan ya nahi boliye.");
}

/* ---- 2. ALL BILLS ---- */
const LOCAL_BILLS = {
  sampleData: true, total: 2685,
  bills: [
    { name: "Light bill (bijli)", amount: 1240, due: "15 December", warn: true,
      note: "Ye bill pichle mahine se 400 rupaye zyada hai. AC ya heater zyada chala hoga, check kar lena." },
    { name: "Water bill (paani)", amount: 385, due: "18 December", warn: false, note: "" },
    { name: "Gas bill", amount: 1060, due: "20 December", warn: false, note: "" },
  ],
  spoken: "Teen bill aaye hain. Light bill 1240 rupaye, last date 15 December. Dhyaan dijiye, ye pichle mahine se 400 rupaye zyada hai. Water bill 385 rupaye, 18 December. Gas bill 1060 rupaye, 20 December. Kul 2685 rupaye. Sab pay kar dun?",
};
async function showBills(parsed) {
  setStatus("Bill dhundh raha hun…", "Light, water, gas");
  let data;
  try { data = await apiJson("/api/bills"); }
  catch (_) { data = JSON.parse(JSON.stringify(LOCAL_BILLS)); }
  const bt = parsed && parsed.billType;
  if (bt && bt !== "sab") {
    const map = { light: "Light", water: "Water", gas: "Gas", mobile: "Mobile" };
    if (bt === "mobile") data.bills = [{ name: "Mobile recharge / bill", amount: 299, due: "25 December", warn: false, note: "" }];
    else data.bills = data.bills.filter((b) => b.name.startsWith(map[bt]));
    data.total = data.bills.reduce((a, b) => a + b.amount, 0);
    data.spoken = data.bills.map((b) => b.name + " " + b.amount + " rupaye, last date " + b.due).join(". ")
      + ". Kul " + data.total + " rupaye. Pay kar dun?";
  }
  state.billsData = data;
  const body = $("billsBody"); body.innerHTML = "";
  data.bills.forEach((b) => {
    const row = el("div", "bill-row");
    const left = el("div");
    left.append(el("strong", null, "🧾 " + b.name), el("div", "meta", "Last date: " + b.due));
    row.append(left, el("span", "amt", "₹" + b.amount));
    body.appendChild(row);
    if (b.warn && b.note) body.appendChild(el("p", "warn", "⚠️ " + b.note));
  });
  body.appendChild(el("p", "spoken", "Kul dena hai: ₹" + data.total));
  body.appendChild(el("p", "safety", "Pay karne se pehle rakam phir sunaya jayega. Aakhri step fingerprint / face se hoga. PIN ya OTP kabhi nahi manga jayega."));
  const yes = () => billsPayPrepared(data);
  const no = () => stopFlow("bill payment");
  body.append(bigActions("Haan, sab pay karo", yes, "Nahi, abhi nahi", no), voiceYesNo(yes, no));
  showOnly("billsCard");
  speak(data.spoken);
}
function billsPayPrepared(data) {
  const body = $("billsBody"); body.innerHTML = "";
  body.appendChild(el("h3", null, "Payment ready hai"));
  body.appendChild(el("p", "spoken", "Kul ₹" + data.total + " — " + data.bills.map((b) => b.name).join(", ") + ". "
    + "Ab sirf apna fingerprint ya face dikhaiye, payment ho jayega. PIN bolna kabhi nahi padega. "
    + "Chaaho to cash on delivery jaisa option bhi chun sakte ho jahan mile."));
  const pay = el("button", "primary wide", "👆 Fingerprint / face se pay karo (demo)");
  pay.addEventListener("click", () => {
    data.bills.forEach((b) => addHistory("Bill pay (demo): " + b.name + " ₹" + b.amount + " · receipt save", "done"));
    const b2 = $("billsBody"); b2.innerHTML = "";
    b2.appendChild(el("div", "okbox", "✅ Bill pay ho gaya (demo), kul ₹" + data.total
      + ". Receipt history me save hai. Agle mahine last date se pehle main khud yaad dila dunga."));
    const done = el("button", "primary wide", "Theek hai");
    done.addEventListener("click", () => { showOnly(null); setStatus("Boliye", "Aur kuch bolna hai to mic dabaiye."); });
    b2.appendChild(done);
    speak("Bill pay ho gaya. Kul " + data.total + " rupaye. Receipt save hai. Agle mahine main khud yaad dila dunga.");
  });
  const cancel = el("button", "danger wide", "Ruk jao, pay mat karo");
  cancel.addEventListener("click", () => stopFlow("bill payment"));
  body.append(pay, cancel);
  showOnly("billsCard");
  speak("Payment ready hai. Kul " + data.total + " rupaye. Fingerprint ya face dikhaiye, payment ho jayega.");
}

/* ---- 3. PHONE FIX ---- */
const LOCAL_PHONECHECK = {
  sampleData: true,
  checks: [
    { name: "Storage (jagah)", status: "problem", detail: "Phone ki jagah 96% bhar gayi hai. Isi liye app ruk ruk kar chal raha hai." },
    { name: "App crash", status: "problem", detail: "WhatsApp 3 baar band hua. Uska purana cache saaf karne se theek hoga." },
    { name: "Internet", status: "ok", detail: "Internet theek chal raha hai." },
    { name: "Battery", status: "ok", detail: "Battery theek hai, koi app zyada battery nahi kha raha." },
    { name: "Update", status: "problem", detail: "Ek system update baki hai. Raat ko Wi-Fi par kar lena." },
  ],
  spoken: "Check ho gaya. Do problem mili. Ek, phone ki jagah 96 percent bhar gayi hai. Do, WhatsApp ka purana cache saaf karna hai. Internet aur battery theek hain. Main safe wala fix kar dun? Kuch delete nahi hoga.",
};
async function showPhoneFix() {
  showOnly("fixCard");
  const body = $("fixBody"); body.innerHTML = "";
  body.appendChild(el("p", "spoken", "⏳ Phone check ho raha hai…"));
  speak("Phone check kar raha hun. Thoda rukiye.");
  let data;
  try { data = await apiJson("/api/phonecheck"); }
  catch (_) { data = LOCAL_PHONECHECK; }
  const names = data.checks.map((c) => c.name);
  for (let i = 0; i < names.length; i++) {
    const row = el("div", "check-row", "⏳ " + names[i] + " check ho raha hai…");
    body.appendChild(row);
    await new Promise((r) => setTimeout(r, 450));
    const c = data.checks[i];
    row.textContent = (c.status === "ok" ? "✅ " : "⚠️ ") + c.name + " — " + c.detail;
  }
  body.appendChild(el("p", "safety", "Safe fix me sirf cache saaf hoga aur app restart hoga. Photo ya file kuch delete nahi hoga. "
    + "Bada step — jaise photo delete ya phone reset — main bina aapke Haan aur saaf warning ke kabhi nahi karunga."));
  const yes = () => phoneFixed();
  const no = () => stopFlow("phone fix");
  body.append(bigActions("Haan, safe fix karo", yes, "Nahi, rehne do", no), voiceYesNo(yes, no));
  speak(data.spoken);
}
function phoneFixed() {
  const body = $("fixBody"); body.innerHTML = "";
  body.appendChild(el("div", "okbox", "✅ Fix ho gaya (demo). Cache saaf ho gaya, WhatsApp restart ho gaya, "
    + "2.1 GB jagah khali ho gayi. Kuch delete nahi hua. Update raat ko Wi-Fi par ho jayega, main yaad dila dunga."));
  body.appendChild(el("p", "warn", "⚠️ Ek baat: agar kabhi photo delete karne ya phone reset karne ki zaroorat padi, "
    + "to main pehle saaf bolkar warning dunga aur aapka Haan lunga. Khud se kabhi nahi karunga."));
  addHistory("Phone fix (demo): cache saaf, app restart, 2.1 GB jagah khali", "done");
  const done = el("button", "primary wide", "Theek hai");
  done.addEventListener("click", () => { showOnly(null); setStatus("Boliye", "Aur kuch bolna hai to mic dabaiye."); });
  body.appendChild(done);
  speak("Fix ho gaya. Cache saaf ho gaya, jagah khali ho gayi. Kuch delete nahi hua.");
}

/* ---- 4. FAMILY REMOTE HELP (Mummy) ---- */
async function showFamily() {
  let data;
  try { data = await apiJson("/api/family"); }
  catch (_) { data = { sampleData: true, request: "Aadhaar ki photo", from: "Beta" }; }
  const body = $("familyBody"); body.innerHTML = "";
  const panels = el("div", "two-panel");
  const beta = el("div", "panel");
  beta.append(el("h3", null, "👨 Beta (bahar hai)"),
    el("p", "spoken", "“Mummy ke phone se Aadhaar ki photo mujhe bhejo.”"),
    el("p", "meta", "Beta ne sirf bola hai. Kaam Mummy ke Haan ke baad hi hoga."));
  const mummy = el("div", "panel mummy");
  mummy.append(el("h3", null, "👩 Mummy ka phone"),
    el("p", "spoken", "🔊 “Mummy ji, aapke bete ne Aadhaar ki photo mangi hai. Bhejun? Sirf Haan ya Nahi boliye.”"));
  panels.append(beta, mummy);
  body.appendChild(panels);
  body.appendChild(el("p", "safety", "Bina Mummy ke Haan ke photo nahi jayegi. Chhup kar control kabhi nahi. Mummy kabhi bhi “Band karo” bol sakti hain."));
  const yes = () => familySearch();
  const no = () => {
    addHistory("Mummy ne mana kiya: Aadhaar photo nahi bheji", "cancelled");
    const b = $("familyBody"); b.innerHTML = "";
    b.appendChild(el("div", "okbox", "🛑 Mummy ne Nahi bola, sab ruk gaya. Photo nahi bheji gayi. Bete ko bata diya gaya hai."));
    const done = el("button", "primary wide", "Theek hai");
    done.addEventListener("click", () => { showOnly(null); setStatus("Boliye", "Aur kuch bolna hai to mic dabaiye."); });
    b.appendChild(done);
    speak("Mummy ne mana kar diya. Kuch nahi bheja gaya.");
  };
  body.append(bigActions("Mummy: Haan, bhej do", yes, "Mummy: Nahi", no), voiceYesNo(yes, no));
  const stop = el("button", "danger wide", "🛑 Band karo (kabhi bhi)");
  stop.addEventListener("click", () => stopFlow("Mummy ki madad"));
  body.appendChild(stop);
  showOnly("familyCard");
  speak("Mummy ji, aapke bete ne Aadhaar ki photo mangi hai. Bhejun? Haan ya nahi boliye.");
}
async function familySearch() {
  const body = $("familyBody"); body.innerHTML = "";
  body.appendChild(el("p", "spoken", "✅ Mummy ne Haan bola. Gallery me photo dhundh raha hun…"));
  speak("Mummy ne haan bola. Photo dhundh raha hun.");
  await new Promise((r) => setTimeout(r, 1200));
  body.innerHTML = "";
  body.appendChild(el("p", "spoken", "Photo mil gayi. Ye wali bhejun?"));
  body.appendChild(el("div", "photo-card", "🪪 Aadhaar card ki photo (demo card — asli photo nahi)"));
  const yes = () => {
    addHistory("Mummy ke phone se Aadhaar photo bete ko bheji (demo, Mummy ke Haan ke baad)", "done");
    addHistory("Beta ko Mummy ki photo mil gayi (demo)", "done");
    const b = $("familyBody"); b.innerHTML = "";
    const panels = el("div", "two-panel");
    const beta = el("div", "panel");
    beta.append(el("h3", null, "👨 Beta"), el("p", "spoken", "✅ Photo mil gayi. Shukriya Mummy!"));
    const mummy = el("div", "panel mummy");
    mummy.append(el("h3", null, "👩 Mummy"), el("p", "spoken", "🔊 “Photo bhej di gayi hai. Kaam ho gaya.”"));
    panels.append(beta, mummy);
    b.append(panels, el("p", "meta", "Dono taraf history me likh gaya hai — kab manga, kab Haan bola, kab bheja."));
    const done = el("button", "primary wide", "Theek hai");
    done.addEventListener("click", () => { showOnly(null); setStatus("Boliye", "Aur kuch bolna hai to mic dabaiye."); });
    b.appendChild(done);
    speak("Photo bhej di gayi hai. Kaam ho gaya.");
  };
  const no = () => stopFlow("photo bhejna");
  body.append(bigActions("Haan, yehi bhejo", yes, "Nahi, ye nahi", no), voiceYesNo(yes, no));
  speak("Photo mil gayi. Ye wali bhejun? Haan ya nahi boliye.");
}

/* ---- 5. SMART CALLING ---- */
const LOCAL_CALLS = {
  "Bijli office": { number: "1912", label: "Bijli shikayat number (demo)", note: "Ye sarkari bijli helpline jaisa number hai." },
  "Customer care": { number: "1800 123 4567", label: "Customer care (demo number)", note: "" },
  "Dukaan wala": { number: "98765 43210", label: "Sharma General Store (demo number)", note: "" },
  "Bank customer care": { number: "1800 111 2211", label: "Bank customer care (demo number)", note: "Bank kabhi OTP ya PIN nahi mangta. Koi mange to phone kaat dijiye." },
};
async function showCallSearch(who) {
  showOnly("callCard");
  const body = $("callBody"); body.innerHTML = "";
  body.appendChild(el("p", "spoken", "🔎 " + who + " ka number saved nahi hai. Internet se dhundh raha hun…"));
  speak(who + " ka number dhundh raha hun.");
  let data;
  try { data = await apiJson("/api/callsearch?q=" + encodeURIComponent(who)); }
  catch (_) {
    const hit = LOCAL_CALLS[who];
    data = hit
      ? { sampleData: true, name: who, number: hit.number, label: hit.label, note: hit.note }
      : { sampleData: true, name: who, number: "98765 00000", label: who + " (demo number — asli app me internet se sahi number milega)", note: "" };
  }
  await new Promise((r) => setTimeout(r, 900));
  body.innerHTML = "";
  body.appendChild(el("p", "spoken", "Number mil gaya: " + data.label + ", " + data.number + ". Yehi number lagau?"));
  if (data.note) body.appendChild(el("p", "warn", "⚠️ " + data.note));
  body.appendChild(el("p", "warn", "⚠️ Dhyaan: anjaan number par koi OTP, PIN ya paisa mange to turant phone kaat dijiye. VoiceSaathi pehle confirm karke hi call lagata hai."));
  const yes = () => {
    addHistory("Call ready (demo): " + data.label + " " + data.number, "done");
    const b = $("callBody"); b.innerHTML = "";
    b.appendChild(el("div", "okbox", "📞 Call lagane ko ready hai: " + data.label + " (" + data.number + "). Neeche button dabate hi phone app khulega."));
    const link = el("a", "primary link-btn wide", "📞 Ab call karo");
    link.href = "tel:" + data.number.replace(/\s/g, "");
    const done = el("button", "secondary wide", "Band karo");
    done.addEventListener("click", () => { showOnly(null); setStatus("Boliye", "Aur kuch bolna hai to mic dabaiye."); });
    b.append(link, done);
    speak("Call ready hai. Button dabaiye, call lagegi.");
  };
  const no = () => stopFlow("call lagana");
  body.append(bigActions("Haan, yehi lagao", yes, "Nahi, ye nahi", no), voiceYesNo(yes, no));
  speak("Number mil gaya. " + data.label + ", " + data.number + ". Yehi lagau? Haan ya nahi boliye.");
}

/* ------------------------------------------------------------ wiring */
function init() {
  applyLanguage();
  renderContacts();
  renderHistory();

  $("micButton").addEventListener("click", () => listen(handleCommand));
  document.querySelectorAll("[data-demo]").forEach((btn) => {
    btn.addEventListener("click", () => handleCommand(btn.getAttribute("data-demo")));
  });
  $("historyChip").addEventListener("click", () => handleCommand("pichla kaam batao"));
  $("parseButton").addEventListener("click", () => handleCommand($("commandText").value));
  $("commandText").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleCommand($("commandText").value); }
  });

  $("yesButton").addEventListener("click", () => {
    if (!state.pending) return;
    if (state.pending.type === "message") confirmMessage();
    else if (state.pending.type === "youtube") confirmYoutube();
    else if (state.pending.type === "simple") confirmSimple();
    else if (state.pending.type === "payment1" || state.pending.type === "payment2") confirmPaymentStep();
    else if (state.pending.type === "sos") { state.pending = null; showCallSearch("Mummy"); }
  });
  $("noButton").addEventListener("click", () => cancelPending("approval wala kaam"));
  $("voiceYesNoButton").addEventListener("click", () =>
    listen((text) => {
      if (isYes(text)) $("yesButton").click();
      else if (isNo(text)) $("noButton").click();
      else { speak("Haan ya nahi boliye."); setStatus("Haan ya nahi boliye", "Aapne bola: " + text); }
    }, "Haan ya nahi boliye"));

  $("compareCancel").addEventListener("click", () => {
    addHistory("Order cancel kiya (daam compare ke baad)", "cancelled");
    showOnly(null);
    setStatus("Order nahi kiya", "Aur kuch bolna hai to mic dabaiye.");
    speak("Order nahi kiya.");
  });
  $("cartYes").addEventListener("click", confirmOrder);
  $("cartNo").addEventListener("click", () => cancelPending("order"));

  $("youtubeVoicePick").addEventListener("click", () =>
    listen((text) => {
      const i = pickNumber(text);
      if (i >= 0 && state.youtubeResults[i]) pickYoutube(i);
      else { speak("Ek wala, do wala ya teen wala boliye."); }
    }, "Ek wala, do wala ya teen wala boliye"));
  $("youtubeCancel").addEventListener("click", () => cancelPending("YouTube"));

  $("researchClose").addEventListener("click", () => { showOnly(null); setStatus("Boliye", "Aur kuch poochhna hai to mic dabaiye."); });
  $("updateClose").addEventListener("click", () => { showOnly(null); setStatus("Boliye", "Aur kuch bolna hai to mic dabaiye."); });
  $("doneClose").addEventListener("click", () => { showOnly(null); setStatus("Boliye", "Mic dabakar boliye."); });

  $("contactPickerButton").addEventListener("click", pickContacts);
  $("historyClear").addEventListener("click", () => {
    state.history = [];
    localStorage.removeItem("vs-history");
    renderHistory();
    speak("History saaf ho gayi.");
  });

  const large = localStorage.getItem("vs-large") === "1";
  $("largeTextToggle").checked = large;
  document.body.classList.toggle("large-text", large);
  $("largeTextToggle").addEventListener("change", (e) => {
    document.body.classList.toggle("large-text", e.target.checked);
    localStorage.setItem("vs-large", e.target.checked ? "1" : "0");
    speak(e.target.checked ? "Akshar bade ho gaye." : "Akshar normal ho gaye.");
  });

  $("voiceSpeedSelect").value = String(state.rate);
  $("voiceSpeedSelect").addEventListener("change", (e) => {
    state.rate = parseFloat(e.target.value);
    localStorage.setItem("vs-rate", e.target.value);
    speak("Bolne ki speed badal gayi. Aisi rahegi.");
  });

  $("languageSelect").value = state.lang;
  $("languageSelect").addEventListener("change", (e) => {
    state.lang = e.target.value;
    localStorage.setItem("vs-lang", state.lang);
    applyLanguage();
    speak(state.lang === "en" ? "Language changed to English." : "Bhasha Hindi ho gayi.");
  });

  $("settingsTestVoice").addEventListener("click", () =>
    speak(state.lang === "en"
      ? "Hello, I am VoiceSaathi. Just speak, and I will do the work."
      : "Namaste, main VoiceSaathi hun. Aap sirf boliye, kaam main karunga."));

  if ("speechSynthesis" in window) window.speechSynthesis.getVoices();
}

document.addEventListener("DOMContentLoaded", init);
