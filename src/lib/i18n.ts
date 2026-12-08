import type { Language } from "@/lib/types";

export type TranslationKeys = {
  brandName: string;
  arenaMode: string;
  proTerminal: string;
  proposeMarket: string;
  verifiedIndependent: string;
  alertsOn: string;
  alertsOff: string;
  verified1x: string;
  guestVerify: string;
  activeBattles: string;
  liveCountSuffix: string;
  searchPlaceholder: string;
  antiItCellActive: string;
  antiItCellSub: string;
  otpVerified: string;
  botsBlocked: string;
  shareCard: string;
  yourCallLocked: string;
  oneTapCall: string;
  tabConsensus: string;
  tabWall: string;
  tabGeo: string;
  tabDebate: string;
  tabNews: string;
  tabTerminal: string;
  blackoutBannerTitle: string;
  blackoutBannerDesc: string;
  wallTitle: string;
  wallSub: string;
  wallPlaceholder: string;
  postAnonymously: string;
  posting: string;
  allIndiaWall: string;
  thisPoll: string;
  topCalibrated: string;
  sortLatest: string;
  groupsTitle: string;
  groupsSub: string;
  newGroup: string;
  cityRadarTitle: string;
  cityRadarSub: string;
  voiceSpeak: string;
  navForecast: string;
  navChaupal: string;
  navGeo: string;
  navDebate: string;
  navAccount: string;
  presetLean: string;
  presetConfident: string;
  presetStrong: string;
  publicMood: string;
  topExperts: string;
  censusBalanced: string;
  shareWhatsApp: string;
  reconnecting: string;
  offlineCached: string;
  switchPoll: string;
};

const EN: TranslationKeys = {
  brandName: "Oracle Arena",
  arenaMode: "Arena",
  proTerminal: "Pro Desk",
  proposeMarket: "Propose",
  verifiedIndependent: "Methodology",
  alertsOn: "Alerts On",
  alertsOff: "Alerts",
  verified1x: "Verified 1.0x",
  guestVerify: "Verify 1.0x",
  activeBattles: "Active Polls",
  liveCountSuffix: "live",
  searchPlaceholder: "Search UP 2027, IPL, RBI, NIFTY...",
  antiItCellActive: "Anti-Sybil Shield Active",
  antiItCellSub: "12-bit SHA-256 PoW + 1-Person-1-Vote",
  otpVerified: "Verified",
  botsBlocked: "Blocked",
  shareCard: "Share Card",
  yourCallLocked: "Active Forecast (Editable)",
  oneTapCall: "Cast Your Call · Zero-Rupee Civic Forecasting",
  tabConsensus: "Forecast",
  tabWall: "Jan Chaupal",
  tabGeo: "City & Geo",
  tabDebate: "Debate & Rank",
  tabNews: "News & Ledger",
  tabTerminal: "Pro Desk",
  blackoutBannerTitle: "ECI Section 126 Quiet Window Active",
  blackoutBannerDesc:
    "Live vote shares and tallies are masked in compliance with Representation of the People Act Sec. 126. Civic discussion on the Anonymous Wall remains open.",
  wallTitle: "Jan Chaupal (Anonymous Wall)",
  wallSub:
    "Speak openly without usernames. Coordinated copy-paste slogans auto-throttle for 60s.",
  wallPlaceholder:
    "Share ground observations without any username (8s slow-mode + duplicate shield active)...",
  postAnonymously: "Post Anonymously",
  posting: "Posting...",
  allIndiaWall: "All India",
  thisPoll: "This Poll",
  topCalibrated: "Top Experts",
  sortLatest: "Latest",
  groupsTitle: "Masked Rooms & 24h Burn",
  groupsSub: "Rotating per-room masks + optional 24h auto-purge.",
  newGroup: "New Room",
  cityRadarTitle: "City & Demographic Pulse",
  cityRadarSub:
    "Compare city mood divergence and balanced state representation across India.",
  voiceSpeak: "Voice",
  navForecast: "Forecast",
  navChaupal: "Chaupal",
  navGeo: "City Pulse",
  navDebate: "Ranks",
  navAccount: "Account",
  presetLean: "Lean 60%",
  presetConfident: "Confident 75%",
  presetStrong: "Strong 90%",
  publicMood: "Public Mood",
  topExperts: "Top 5% Experts",
  censusBalanced: "Balanced Mood",
  shareWhatsApp: "Share on WhatsApp",
  reconnecting: "Reconnecting to live feed...",
  offlineCached: "Offline — showing cached consensus",
  switchPoll: "Switch Poll",
};

const HI: TranslationKeys = {
  brandName: "ऑरेकल अखाड़ा",
  arenaMode: "अखाड़ा",
  proTerminal: "प्रो डेस्क",
  proposeMarket: "नया पोल",
  verifiedIndependent: "पद्धति",
  alertsOn: "अलर्ट चालू",
  alertsOff: "अलर्ट",
  verified1x: "सत्यापित 1.0x",
  guestVerify: "सत्यापित करें",
  activeBattles: "सक्रिय पोल",
  liveCountSuffix: "लाइव",
  searchPlaceholder: "यूपी 2027, IPL, RBI, NIFTY खोजें...",
  antiItCellActive: "एंटी-बॉट सुरक्षा सक्रिय",
  antiItCellSub: "12-बिट SHA-256 PoW + 1-व्यक्ति-1-मत",
  otpVerified: "सत्यापित",
  botsBlocked: "ब्लॉक",
  shareCard: "शेयर कार्ड",
  yourCallLocked: "सक्रिय अनुमान (बदला जा सकता है)",
  oneTapCall: "अपना अनुमान दें · शून्य-रुपया जनमत मंच",
  tabConsensus: "जनमत चार्ट",
  tabWall: "जन चौपाल",
  tabGeo: "शहर व क्षेत्र",
  tabDebate: "बहस व रैंक",
  tabNews: "खबरें व रिकॉर्ड",
  tabTerminal: "प्रो डेस्क",
  blackoutBannerTitle: "चुनाव आयोग धारा 126 साइलेंट पीरियड सक्रिय",
  blackoutBannerDesc:
    "मतदान से 48 घंटे पहले लाइव परिणाम संख्या अस्थायी रूप से छिपाई गई है। जनहित मुद्दों पर गुमनाम चर्चा जारी है।",
  wallTitle: "जन चौपाल (गुमनाम वॉल)",
  wallSub: "बिना नाम बताए खुलकर लिखें। कॉपी-पेस्ट नारे 60 सेकंड के लिए स्वतः ब्लॉक होते हैं।",
  wallPlaceholder: "बिना किसी यूज़रनेम के अपनी ईमानदार राय लिखें (8s स्लो-मोड सक्रिय)...",
  postAnonymously: "गुमनाम पोस्ट करें",
  posting: "पोस्ट हो रहा है...",
  allIndiaWall: "पूरा भारत",
  thisPoll: "यह पोल",
  topCalibrated: "शीर्ष विशेषज्ञ",
  sortLatest: "नवीनतम",
  groupsTitle: "मास्क रूम और 24h बर्न",
  groupsSub: "हर रूम में बदलता मास्क + 24 घंटे में स्वतः नष्ट होने वाला चैट रूम।",
  newGroup: "नया रूम",
  cityRadarTitle: "शहर व क्षेत्रीय पल्स",
  cityRadarSub: "शहरों की ज़मीनी भावना और संतुलित जनमत देखें।",
  voiceSpeak: "बोलें",
  navForecast: "अनुमान",
  navChaupal: "चौपाल",
  navGeo: "शहर",
  navDebate: "रैंक",
  navAccount: "खाता",
  presetLean: "हल्का 60%",
  presetConfident: "पक्का 75%",
  presetStrong: "मज़बूत 90%",
  publicMood: "जनता की राय",
  topExperts: "शीर्ष 5% विशेषज्ञ",
  censusBalanced: "संतुलित राय",
  shareWhatsApp: "WhatsApp पर शेयर करें",
  reconnecting: "लाइव फ़ीड से जुड़ रहा है...",
  offlineCached: "ऑफ़लाइन — सेव किया गया रुझान",
  switchPoll: "पोल बदलें",
};

export function t(lang: Language): TranslationKeys {
  return lang === "hi" ? HI : EN;
}
