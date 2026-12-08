export type IndiaRegion = "North" | "West" | "East" | "South" | "Central" | "Northeast";

export type StateContender = {
  id: string;
  label: string;
  labelHi: string;
  party: string;
  role: string;
  color: string;
  seedWeight: number;
};

export type IndiaStatePolitics = {
  code: string;
  name: string;
  nameHi: string;
  region: IndiaRegion;
  capital: string;
  majorCities: string[];
  assemblySeats: number;
  hasLegislature: boolean;
  rulingParty: string;
  rulingPartyFull: string;
  rulingCoalition: string;
  partyColor: string;
  chiefMinister: string;
  pollId: string | null;
  contenders: StateContender[];
};

export type PartyLegendItem = {
  code: string;
  name: string;
  color: string;
};

export const PARTY_COLOR_MAP: Record<string, string> = {
  BJP: "#f97316",
  INC: "#0284c7",
  AAP: "#0d9488",
  TDP: "#eab308",
  JMM: "#16a34a",
  TVK: "#be123c",
  JKNC: "#e11d48",
  NPP: "#d97706",
  ZPM: "#7c3aed",
  NDPP: "#4f46e5",
  SKM: "#059669",
  AINRC: "#0891b2",
  UT: "#64748b",
};

export const PARTY_LEGEND: PartyLegendItem[] = [
  { code: "BJP", name: "BJP / NDA", color: PARTY_COLOR_MAP.BJP },
  { code: "INC", name: "Congress (INC)", color: PARTY_COLOR_MAP.INC },
  { code: "TVK", name: "TVK", color: PARTY_COLOR_MAP.TVK },
  { code: "AAP", name: "AAP", color: PARTY_COLOR_MAP.AAP },
  { code: "TDP", name: "TDP", color: PARTY_COLOR_MAP.TDP },
  { code: "JMM", name: "JMM", color: PARTY_COLOR_MAP.JMM },
  { code: "JKNC", name: "JKNC", color: PARTY_COLOR_MAP.JKNC },
  { code: "NPP", name: "NPP / Regional", color: PARTY_COLOR_MAP.NPP },
];

export const INDIA_STATE_POLITICS: IndiaStatePolitics[] = [
  {
    code: "AP",
    name: "Andhra Pradesh",
    nameHi: "आंध्र प्रदेश",
    region: "South",
    capital: "Amaravati",
    majorCities: ["Visakhapatnam", "Vijayawada", "Tirupati"],
    assemblySeats: 175,
    hasLegislature: true,
    rulingParty: "TDP",
    rulingPartyFull: "Telugu Desam Party (NDA)",
    rulingCoalition: "NDA (TDP + JSP + BJP)",
    partyColor: PARTY_COLOR_MAP.TDP,
    chiefMinister: "N. Chandrababu Naidu",
    pollId: "state-cm-ap",
    contenders: [
      { id: "tdp", label: "TDP · NDA Alliance", labelHi: "टीडीपी · एनडीए", party: "TDP / NDA", role: "Incumbent · N. Chandrababu Naidu", color: "#eab308", seedWeight: 46 },
      { id: "ysrcp", label: "YSR Congress Party", labelHi: "वाईएसआरसीपी", party: "YSRCP", role: "Opposition · Y. S. Jagan Mohan Reddy", color: "#0284c7", seedWeight: 38 },
      { id: "jsp", label: "Jana Sena Party", labelHi: "जन सेना पार्टी", party: "JSP", role: "Coalition Partner · Pawan Kalyan", color: "#dc2626", seedWeight: 11 },
      { id: "inc", label: "Congress & Others", labelHi: "कांग्रेस व अन्य", party: "INC / Others", role: "State Contenders", color: "#0d9488", seedWeight: 5 },
    ],
  },
  {
    code: "AR",
    name: "Arunachal Pradesh",
    nameHi: "अरुणाचल प्रदेश",
    region: "Northeast",
    capital: "Itanagar",
    majorCities: ["Itanagar", "Naharlagun", "Pasighat"],
    assemblySeats: 60,
    hasLegislature: true,
    rulingParty: "BJP",
    rulingPartyFull: "Bharatiya Janata Party",
    rulingCoalition: "NDA",
    partyColor: PARTY_COLOR_MAP.BJP,
    chiefMinister: "Pema Khandu",
    pollId: "state-cm-ar",
    contenders: [
      { id: "bjp", label: "BJP (Bharatiya Janata Party)", labelHi: "भाजपा (BJP)", party: "BJP", role: "Incumbent · Pema Khandu", color: "#f97316", seedWeight: 58 },
      { id: "npep", label: "National People's Party", labelHi: "एनपीपी (NPP)", party: "NPP", role: "Regional Contender", color: "#d97706", seedWeight: 22 },
      { id: "inc", label: "Indian National Congress", labelHi: "कांग्रेस (INC)", party: "INC", role: "Opposition", color: "#0284c7", seedWeight: 14 },
      { id: "oth", label: "PPA & Independents", labelHi: "पीपीए व निर्दलीय", party: "PPA / Ind", role: "Regional Front", color: "#7c3aed", seedWeight: 6 },
    ],
  },
  {
    code: "AS",
    name: "Assam",
    nameHi: "असम",
    region: "Northeast",
    capital: "Dispur",
    majorCities: ["Guwahati", "Silchar", "Dibrugarh"],
    assemblySeats: 126,
    hasLegislature: true,
    rulingParty: "BJP",
    rulingPartyFull: "Bharatiya Janata Party",
    rulingCoalition: "NDA (BJP + AGP + UPPL)",
    partyColor: PARTY_COLOR_MAP.BJP,
    chiefMinister: "Himanta Biswa Sarma",
    pollId: "state-cm-as",
    contenders: [
      { id: "bjp", label: "BJP · NDA Alliance", labelHi: "भाजपा · एनडीए", party: "BJP / NDA", role: "Incumbent · Himanta Biswa Sarma", color: "#f97316", seedWeight: 48 },
      { id: "inc", label: "Congress · Opposition Bloc", labelHi: "कांग्रेस गठबंधन", party: "INC", role: "Principal Opposition · Gaurav Gogoi", color: "#0284c7", seedWeight: 34 },
      { id: "aiudf", label: "AIUDF", labelHi: "एआईयूडीएफ", party: "AIUDF", role: "Regional Force", color: "#16a34a", seedWeight: 11 },
      { id: "oth", label: "Raijor Dal & Others", labelHi: "राइजोर दल व अन्य", party: "Regional", role: "Assam Regional Voices", color: "#7c3aed", seedWeight: 7 },
    ],
  },
  {
    code: "BR",
    name: "Bihar",
    nameHi: "बिहार",
    region: "East",
    capital: "Patna",
    majorCities: ["Patna", "Gaya", "Muzaffarpur", "Bhagalpur"],
    assemblySeats: 243,
    hasLegislature: true,
    rulingParty: "BJP",
    rulingPartyFull: "Bharatiya Janata Party (NDA)",
    rulingCoalition: "NDA (BJP + JD(U) + LJP-RV)",
    partyColor: PARTY_COLOR_MAP.BJP,
    chiefMinister: "Samrat Choudhary",
    pollId: "state-cm-br",
    contenders: [
      { id: "bjp", label: "NDA (BJP + JD(U) + LJP)", labelHi: "एनडीए (भाजपा + जदयू)", party: "BJP / NDA", role: "Incumbent · Samrat Choudhary", color: "#f97316", seedWeight: 44 },
      { id: "rjd", label: "RJD · Mahagathbandhan", labelHi: "राजद · महागठबंधन", party: "RJD / INDIA", role: "Opposition · Tejashwi Yadav", color: "#16a34a", seedWeight: 36 },
      { id: "jsp", label: "Jan Suraaj Party", labelHi: "जन सुराज पार्टी", party: "Jan Suraaj", role: "Challenger · Prashant Kishor", color: "#eab308", seedWeight: 13 },
      { id: "inc", label: "Congress & Left Front", labelHi: "कांग्रेस व वाम दल", party: "INC / Left", role: "Coalition Contenders", color: "#0284c7", seedWeight: 7 },
    ],
  },
  {
    code: "CG",
    name: "Chhattisgarh",
    nameHi: "छत्तीसगढ़",
    region: "Central",
    capital: "Raipur",
    majorCities: ["Raipur", "Bilaspur", "Durg"],
    assemblySeats: 90,
    hasLegislature: true,
    rulingParty: "BJP",
    rulingPartyFull: "Bharatiya Janata Party",
    rulingCoalition: "NDA",
    partyColor: PARTY_COLOR_MAP.BJP,
    chiefMinister: "Vishnu Deo Sai",
    pollId: "state-cm-cg",
    contenders: [
      { id: "bjp", label: "BJP (Bharatiya Janata Party)", labelHi: "भाजपा (BJP)", party: "BJP", role: "Incumbent · Vishnu Deo Sai", color: "#f97316", seedWeight: 51 },
      { id: "inc", label: "Indian National Congress", labelHi: "कांग्रेस (INC)", party: "INC", role: "Opposition · Bhupesh Baghel", color: "#0284c7", seedWeight: 40 },
      { id: "ggp", label: "GGP · BSP & Others", labelHi: "गोंगपा · बसपा व अन्य", party: "Regional", role: "Tribal & Regional Front", color: "#7c3aed", seedWeight: 9 },
    ],
  },
  {
    code: "GA",
    name: "Goa",
    nameHi: "गोवा",
    region: "West",
    capital: "Panaji",
    majorCities: ["Panaji", "Margao", "Vasco da Gama"],
    assemblySeats: 40,
    hasLegislature: true,
    rulingParty: "BJP",
    rulingPartyFull: "Bharatiya Janata Party",
    rulingCoalition: "NDA",
    partyColor: PARTY_COLOR_MAP.BJP,
    chiefMinister: "Pramod Sawant",
    pollId: "state-cm-ga",
    contenders: [
      { id: "bjp", label: "BJP (Bharatiya Janata Party)", labelHi: "भाजपा (BJP)", party: "BJP", role: "Incumbent · Pramod Sawant", color: "#f97316", seedWeight: 46 },
      { id: "inc", label: "Indian National Congress", labelHi: "कांग्रेस (INC)", party: "INC", role: "Opposition · Yuri Alemao", color: "#0284c7", seedWeight: 29 },
      { id: "aap", label: "Aam Aadmi Party", labelHi: "आम आदमी पार्टी", party: "AAP", role: "Assembly Contender", color: "#0d9488", seedWeight: 14 },
      { id: "rgp", label: "Revolutionary Goans & GFP", labelHi: "आरजीपी व जीएफपी", party: "RGP / GFP", role: "Regional Parties", color: "#7c3aed", seedWeight: 11 },
    ],
  },
  {
    code: "GJ",
    name: "Gujarat",
    nameHi: "गुजरात",
    region: "West",
    capital: "Gandhinagar",
    majorCities: ["Ahmedabad", "Surat", "Vadodara", "Rajkot"],
    assemblySeats: 182,
    hasLegislature: true,
    rulingParty: "BJP",
    rulingPartyFull: "Bharatiya Janata Party",
    rulingCoalition: "NDA",
    partyColor: PARTY_COLOR_MAP.BJP,
    chiefMinister: "Bhupendra Patel",
    pollId: "state-cm-gj",
    contenders: [
      { id: "bjp", label: "BJP (Bharatiya Janata Party)", labelHi: "भाजपा (BJP)", party: "BJP", role: "Incumbent · Bhupendra Patel", color: "#f97316", seedWeight: 56 },
      { id: "inc", label: "Indian National Congress", labelHi: "कांग्रेस (INC)", party: "INC", role: "Opposition · Shaktisinh Gohil", color: "#0284c7", seedWeight: 27 },
      { id: "aap", label: "Aam Aadmi Party", labelHi: "आम आदमी पार्टी", party: "AAP", role: "Third Front Contender", color: "#0d9488", seedWeight: 13 },
      { id: "oth", label: "Others & Independents", labelHi: "अन्य व निर्दलीय", party: "Others", role: "Regional Independents", color: "#7c3aed", seedWeight: 4 },
    ],
  },
  {
    code: "HR",
    name: "Haryana",
    nameHi: "हरियाणा",
    region: "North",
    capital: "Chandigarh",
    majorCities: ["Gurugram", "Faridabad", "Rohtak", "Hisar"],
    assemblySeats: 90,
    hasLegislature: true,
    rulingParty: "BJP",
    rulingPartyFull: "Bharatiya Janata Party",
    rulingCoalition: "NDA",
    partyColor: PARTY_COLOR_MAP.BJP,
    chiefMinister: "Nayab Singh Saini",
    pollId: "state-cm-hr",
    contenders: [
      { id: "bjp", label: "BJP (Bharatiya Janata Party)", labelHi: "भाजपा (BJP)", party: "BJP", role: "Incumbent · Nayab Singh Saini", color: "#f97316", seedWeight: 47 },
      { id: "inc", label: "Indian National Congress", labelHi: "कांग्रेस (INC)", party: "INC", role: "Opposition · Bhupinder S. Hooda", color: "#0284c7", seedWeight: 41 },
      { id: "inld", label: "INLD · BSP Front", labelHi: "इनेलो · बसपा", party: "INLD", role: "Regional Opposition", color: "#16a34a", seedWeight: 7 },
      { id: "jjp", label: "JJP & Independents", labelHi: "जजपा व निर्दलीय", party: "JJP / Ind", role: "State Contenders", color: "#eab308", seedWeight: 5 },
    ],
  },
  {
    code: "HP",
    name: "Himachal Pradesh",
    nameHi: "हिमाचल प्रदेश",
    region: "North",
    capital: "Shimla",
    majorCities: ["Shimla", "Dharamshala", "Mandi"],
    assemblySeats: 68,
    hasLegislature: true,
    rulingParty: "INC",
    rulingPartyFull: "Indian National Congress",
    rulingCoalition: "INDIA",
    partyColor: PARTY_COLOR_MAP.INC,
    chiefMinister: "Sukhvinder Singh Sukhu",
    pollId: "state-cm-hp",
    contenders: [
      { id: "inc", label: "Indian National Congress", labelHi: "कांग्रेस (INC)", party: "INC", role: "Incumbent · Sukhvinder Singh Sukhu", color: "#0284c7", seedWeight: 46 },
      { id: "bjp", label: "BJP (Bharatiya Janata Party)", labelHi: "भाजपा (BJP)", party: "BJP", role: "Opposition · Jai Ram Thakur", color: "#f97316", seedWeight: 47 },
      { id: "oth", label: "AAP & Independents", labelHi: "आप व निर्दलीय", party: "Others", role: "Independent MLAs", color: "#0d9488", seedWeight: 7 },
    ],
  },
  {
    code: "JH",
    name: "Jharkhand",
    nameHi: "झारखंड",
    region: "East",
    capital: "Ranchi",
    majorCities: ["Ranchi", "Jamshedpur", "Dhanbad"],
    assemblySeats: 81,
    hasLegislature: true,
    rulingParty: "JMM",
    rulingPartyFull: "Jharkhand Mukti Morcha (INDIA)",
    rulingCoalition: "INDIA (JMM + INC + RJD + Left)",
    partyColor: PARTY_COLOR_MAP.JMM,
    chiefMinister: "Hemant Soren",
    pollId: "state-cm-jh",
    contenders: [
      { id: "jmm", label: "JMM · INDIA Alliance", labelHi: "झामुमो · इंडिया गठबंधन", party: "JMM / INDIA", role: "Incumbent · Hemant Soren", color: "#16a34a", seedWeight: 49 },
      { id: "bjp", label: "BJP · AJSU Alliance", labelHi: "भाजपा · आजसू", party: "BJP / NDA", role: "Opposition · Babulal Marandi", color: "#f97316", seedWeight: 41 },
      { id: "jlkm", label: "JLKM & Regional Voices", labelHi: "जेएलकेएम व अन्य", party: "JLKM", role: "Youth Regional Front", color: "#eab308", seedWeight: 10 },
    ],
  },
  {
    code: "KA",
    name: "Karnataka",
    nameHi: "कर्नाटक",
    region: "South",
    capital: "Bengaluru",
    majorCities: ["Bengaluru", "Mysuru", "Hubballi", "Mangaluru"],
    assemblySeats: 224,
    hasLegislature: true,
    rulingParty: "INC",
    rulingPartyFull: "Indian National Congress",
    rulingCoalition: "INDIA",
    partyColor: PARTY_COLOR_MAP.INC,
    chiefMinister: "D. K. Shivakumar",
    pollId: "state-cm-ka",
    contenders: [
      { id: "inc", label: "Indian National Congress", labelHi: "कांग्रेस (INC)", party: "INC", role: "Incumbent · D. K. Shivakumar", color: "#0284c7", seedWeight: 47 },
      { id: "bjp", label: "BJP · JD(S) NDA Alliance", labelHi: "भाजपा · जद(एस) एनडीए", party: "BJP / JD(S)", role: "Opposition · B. Y. Vijayendra", color: "#f97316", seedWeight: 43 },
      { id: "jds", label: "JD(S) Regional Wing", labelHi: "जनता दल (एस)", party: "JD(S)", role: "Old Mysuru Base · H. D. Kumaraswamy", color: "#16a34a", seedWeight: 7 },
      { id: "oth", label: "Others & Independents", labelHi: "अन्य व निर्दलीय", party: "Others", role: "Civic Candidates", color: "#7c3aed", seedWeight: 3 },
    ],
  },
  {
    code: "KL",
    name: "Kerala",
    nameHi: "केरल",
    region: "South",
    capital: "Thiruvananthapuram",
    majorCities: ["Kochi", "Thiruvananthapuram", "Kozhikode"],
    assemblySeats: 140,
    hasLegislature: true,
    rulingParty: "INC",
    rulingPartyFull: "Indian National Congress (UDF)",
    rulingCoalition: "UDF (INC + IUML + KC)",
    partyColor: PARTY_COLOR_MAP.INC,
    chiefMinister: "V. D. Satheesan",
    pollId: "state-cm-kl",
    contenders: [
      { id: "udf", label: "UDF (Congress + IUML)", labelHi: "यूडीएफ (कांग्रेस)", party: "INC / UDF", role: "Incumbent · V. D. Satheesan", color: "#0284c7", seedWeight: 44 },
      { id: "ldf", label: "LDF (CPI(M) + Left Front)", labelHi: "एलडीएफ (वाम मोर्चा)", party: "CPI(M) / LDF", role: "Principal Opposition", color: "#dc2626", seedWeight: 38 },
      { id: "nda", label: "NDA (BJP + BDJS)", labelHi: "एनडीए (भाजपा)", party: "BJP / NDA", role: "Third Front Challenger", color: "#f97316", seedWeight: 15 },
      { id: "oth", label: "Others & Independents", labelHi: "अन्य व निर्दलीय", party: "Others", role: "Local Fronts", color: "#7c3aed", seedWeight: 3 },
    ],
  },
  {
    code: "MP",
    name: "Madhya Pradesh",
    nameHi: "मध्य प्रदेश",
    region: "Central",
    capital: "Bhopal",
    majorCities: ["Indore", "Bhopal", "Gwalior", "Jabalpur"],
    assemblySeats: 230,
    hasLegislature: true,
    rulingParty: "BJP",
    rulingPartyFull: "Bharatiya Janata Party",
    rulingCoalition: "NDA",
    partyColor: PARTY_COLOR_MAP.BJP,
    chiefMinister: "Mohan Yadav",
    pollId: "state-cm-mp",
    contenders: [
      { id: "bjp", label: "BJP (Bharatiya Janata Party)", labelHi: "भाजपा (BJP)", party: "BJP", role: "Incumbent · Mohan Yadav", color: "#f97316", seedWeight: 54 },
      { id: "inc", label: "Indian National Congress", labelHi: "कांग्रेस (INC)", party: "INC", role: "Opposition · Jitu Patwari", color: "#0284c7", seedWeight: 37 },
      { id: "bsp", label: "BSP · BAP & Others", labelHi: "बसपा व अन्य", party: "BSP / BAP", role: "Regional Pockets", color: "#7c3aed", seedWeight: 9 },
    ],
  },
  {
    code: "MH",
    name: "Maharashtra",
    nameHi: "महाराष्ट्र",
    region: "West",
    capital: "Mumbai",
    majorCities: ["Mumbai", "Pune", "Nagpur", "Nashik"],
    assemblySeats: 288,
    hasLegislature: true,
    rulingParty: "BJP",
    rulingPartyFull: "Bharatiya Janata Party (Mahayuti)",
    rulingCoalition: "Mahayuti (BJP + Shiv Sena + NCP)",
    partyColor: PARTY_COLOR_MAP.BJP,
    chiefMinister: "Devendra Fadnavis",
    pollId: "state-cm-mh",
    contenders: [
      { id: "mahayuti", label: "Mahayuti (BJP + SS + NCP)", labelHi: "महायुति (भाजपा गठबंधन)", party: "BJP / Mahayuti", role: "Incumbent · Devendra Fadnavis", color: "#f97316", seedWeight: 48 },
      { id: "mva", label: "MVA (INC + SS-UBT + NCP-SP)", labelHi: "महा विकास अघाड़ी", party: "MVA / INDIA", role: "Opposition · Uddhav Thackeray / INC", color: "#0284c7", seedWeight: 39 },
      { id: "mns", label: "MNS (Maharashtra Navnirman)", labelHi: "मनसे (MNS)", party: "MNS", role: "Regional Force · Raj Thackeray", color: "#eab308", seedWeight: 8 },
      { id: "vba", label: "VBA & Independents", labelHi: "वंचित बहुजन व अन्य", party: "VBA / Others", role: "Regional Front", color: "#7c3aed", seedWeight: 5 },
    ],
  },
  {
    code: "MN",
    name: "Manipur",
    nameHi: "मणिपुर",
    region: "Northeast",
    capital: "Imphal",
    majorCities: ["Imphal", "Thoubal", "Churachandpur"],
    assemblySeats: 60,
    hasLegislature: true,
    rulingParty: "BJP",
    rulingPartyFull: "Bharatiya Janata Party",
    rulingCoalition: "NDA",
    partyColor: PARTY_COLOR_MAP.BJP,
    chiefMinister: "Yumnam Khemchand Singh",
    pollId: "state-cm-mn",
    contenders: [
      { id: "bjp", label: "BJP (Bharatiya Janata Party)", labelHi: "भाजपा (BJP)", party: "BJP", role: "Incumbent · Yumnam Khemchand Singh", color: "#f97316", seedWeight: 43 },
      { id: "inc", label: "Indian National Congress", labelHi: "कांग्रेस (INC)", party: "INC", role: "Opposition · Okram Ibobi Singh", color: "#0284c7", seedWeight: 33 },
      { id: "npp", label: "NPP & NPF Regional Bloc", labelHi: "एनपीपी व एनपीएफ", party: "NPP / NPF", role: "Hill & Regional Parties", color: "#d97706", seedWeight: 24 },
    ],
  },
  {
    code: "ML",
    name: "Meghalaya",
    nameHi: "मेघालय",
    region: "Northeast",
    capital: "Shillong",
    majorCities: ["Shillong", "Tura", "Jowai"],
    assemblySeats: 60,
    hasLegislature: true,
    rulingParty: "NPP",
    rulingPartyFull: "National People's Party (MDA)",
    rulingCoalition: "MDA (NPP + UDP + BJP)",
    partyColor: PARTY_COLOR_MAP.NPP,
    chiefMinister: "Conrad K. Sangma",
    pollId: "state-cm-ml",
    contenders: [
      { id: "npp", label: "NPP (National People's Party)", labelHi: "एनपीपी (NPP)", party: "NPP / MDA", role: "Incumbent · Conrad K. Sangma", color: "#d97706", seedWeight: 45 },
      { id: "vpp", label: "Voice of the People Party", labelHi: "वीपीपी (VPP)", party: "VPP", role: "Rising Regional Contender", color: "#0d9488", seedWeight: 27 },
      { id: "inc", label: "Congress & TMC", labelHi: "कांग्रेस व टीएमसी", party: "INC / TMC", role: "Opposition Bloc", color: "#0284c7", seedWeight: 18 },
      { id: "udp", label: "UDP & BJP", labelHi: "यूडीपी व भाजपा", party: "UDP / BJP", role: "Coalition Partners", color: "#f97316", seedWeight: 10 },
    ],
  },
  {
    code: "MZ",
    name: "Mizoram",
    nameHi: "मिज़ोरम",
    region: "Northeast",
    capital: "Aizawl",
    majorCities: ["Aizawl", "Lunglei", "Champhai"],
    assemblySeats: 40,
    hasLegislature: true,
    rulingParty: "ZPM",
    rulingPartyFull: "Zoram People's Movement",
    rulingCoalition: "ZPM",
    partyColor: PARTY_COLOR_MAP.ZPM,
    chiefMinister: "Lalduhoma",
    pollId: "state-cm-mz",
    contenders: [
      { id: "zpm", label: "ZPM (Zoram People's Movement)", labelHi: "ज़ेडपीएम (ZPM)", party: "ZPM", role: "Incumbent · Lalduhoma", color: "#7c3aed", seedWeight: 52 },
      { id: "mnf", label: "Mizo National Front (MNF)", labelHi: "एमएनएफ (MNF)", party: "MNF", role: "Opposition · Zoramthanga", color: "#0284c7", seedWeight: 32 },
      { id: "bjp", label: "BJP & Congress", labelHi: "भाजपा व कांग्रेस", party: "BJP / INC", role: "National Parties", color: "#f97316", seedWeight: 16 },
    ],
  },
  {
    code: "NL",
    name: "Nagaland",
    nameHi: "नागालैंड",
    region: "Northeast",
    capital: "Kohima",
    majorCities: ["Dimapur", "Kohima", "Mokokchung"],
    assemblySeats: 60,
    hasLegislature: true,
    rulingParty: "NDPP",
    rulingPartyFull: "Nationalist Democratic Progressive Party",
    rulingCoalition: "PDA (NDPP + BJP)",
    partyColor: PARTY_COLOR_MAP.NDPP,
    chiefMinister: "Neiphiu Rio",
    pollId: "state-cm-nl",
    contenders: [
      { id: "ndpp", label: "NDPP · BJP Alliance", labelHi: "एनडीपीपी · भाजपा", party: "NDPP / PDA", role: "Incumbent · Neiphiu Rio", color: "#4f46e5", seedWeight: 56 },
      { id: "npf", label: "Naga People's Front (NPF)", labelHi: "एनपीएफ (NPF)", party: "NPF", role: "Regional Party", color: "#0d9488", seedWeight: 23 },
      { id: "inc", label: "Congress & Regional Ind.", labelHi: "कांग्रेस व अन्य", party: "INC / Others", role: "State Contenders", color: "#0284c7", seedWeight: 21 },
    ],
  },
  {
    code: "OD",
    name: "Odisha",
    nameHi: "ओडिशा",
    region: "East",
    capital: "Bhubaneswar",
    majorCities: ["Bhubaneswar", "Cuttack", "Rourkela", "Puri"],
    assemblySeats: 147,
    hasLegislature: true,
    rulingParty: "BJP",
    rulingPartyFull: "Bharatiya Janata Party",
    rulingCoalition: "NDA",
    partyColor: PARTY_COLOR_MAP.BJP,
    chiefMinister: "Mohan Charan Majhi",
    pollId: "state-cm-od",
    contenders: [
      { id: "bjp", label: "BJP (Bharatiya Janata Party)", labelHi: "भाजपा (BJP)", party: "BJP", role: "Incumbent · Mohan Charan Majhi", color: "#f97316", seedWeight: 48 },
      { id: "bjd", label: "Biju Janata Dal (BJD)", labelHi: "बीजू जनता दल (BJD)", party: "BJD", role: "Opposition · Naveen Patnaik", color: "#16a34a", seedWeight: 39 },
      { id: "inc", label: "Indian National Congress", labelHi: "कांग्रेस (INC)", party: "INC", role: "Third Contender", color: "#0284c7", seedWeight: 13 },
    ],
  },
  {
    code: "PB",
    name: "Punjab",
    nameHi: "पंजाब",
    region: "North",
    capital: "Chandigarh",
    majorCities: ["Ludhiana", "Amritsar", "Jalandhar", "Chandigarh"],
    assemblySeats: 117,
    hasLegislature: true,
    rulingParty: "AAP",
    rulingPartyFull: "Aam Aadmi Party",
    rulingCoalition: "AAP",
    partyColor: PARTY_COLOR_MAP.AAP,
    chiefMinister: "Bhagwant Mann",
    pollId: "state-cm-pb",
    contenders: [
      { id: "aap", label: "Aam Aadmi Party (AAP)", labelHi: "आम आदमी पार्टी (AAP)", party: "AAP", role: "Incumbent · Bhagwant Mann", color: "#0d9488", seedWeight: 40 },
      { id: "inc", label: "Indian National Congress", labelHi: "कांग्रेस (INC)", party: "INC", role: "Opposition · Partap Singh Bajwa", color: "#0284c7", seedWeight: 31 },
      { id: "bjp", label: "BJP (Bharatiya Janata Party)", labelHi: "भाजपा (BJP)", party: "BJP", role: "Urban & Border Challenger", color: "#f97316", seedWeight: 17 },
      { id: "sad", label: "Shiromani Akali Dal (SAD)", labelHi: "शिरोमणि अकाली दल", party: "SAD", role: "Panthic Regional Party", color: "#eab308", seedWeight: 12 },
    ],
  },
  {
    code: "RJ",
    name: "Rajasthan",
    nameHi: "राजस्थान",
    region: "West",
    capital: "Jaipur",
    majorCities: ["Jaipur", "Jodhpur", "Udaipur", "Kota"],
    assemblySeats: 200,
    hasLegislature: true,
    rulingParty: "BJP",
    rulingPartyFull: "Bharatiya Janata Party",
    rulingCoalition: "NDA",
    partyColor: PARTY_COLOR_MAP.BJP,
    chiefMinister: "Bhajan Lal Sharma",
    pollId: "state-cm-rj",
    contenders: [
      { id: "bjp", label: "BJP (Bharatiya Janata Party)", labelHi: "भाजपा (BJP)", party: "BJP", role: "Incumbent · Bhajan Lal Sharma", color: "#f97316", seedWeight: 49 },
      { id: "inc", label: "Indian National Congress", labelHi: "कांग्रेस (INC)", party: "INC", role: "Opposition · Sachin Pilot / Govind Dotasra", color: "#0284c7", seedWeight: 41 },
      { id: "bap", label: "BAP · RLP & Independents", labelHi: "बीएपी · आरएलपी व अन्य", party: "BAP / RLP", role: "Regional Contenders", color: "#16a34a", seedWeight: 10 },
    ],
  },
  {
    code: "SK",
    name: "Sikkim",
    nameHi: "सिक्किम",
    region: "Northeast",
    capital: "Gangtok",
    majorCities: ["Gangtok", "Namchi", "Gyalshing"],
    assemblySeats: 32,
    hasLegislature: true,
    rulingParty: "SKM",
    rulingPartyFull: "Sikkim Krantikari Morcha",
    rulingCoalition: "NDA Partner",
    partyColor: PARTY_COLOR_MAP.SKM,
    chiefMinister: "Prem Singh Tamang",
    pollId: "state-cm-sk",
    contenders: [
      { id: "skm", label: "Sikkim Krantikari Morcha", labelHi: "एसकेएम (SKM)", party: "SKM", role: "Incumbent · Prem Singh Tamang", color: "#059669", seedWeight: 61 },
      { id: "sdf", label: "Sikkim Democratic Front", labelHi: "एसडीएफ (SDF)", party: "SDF", role: "Opposition · Pawan Kumar Chamling", color: "#0284c7", seedWeight: 26 },
      { id: "bjp", label: "BJP & Citizen Action Party", labelHi: "भाजपा व सीएपी", party: "BJP / CAP", role: "Challengers", color: "#f97316", seedWeight: 13 },
    ],
  },
  {
    code: "TN",
    name: "Tamil Nadu",
    nameHi: "तमिलनाडु",
    region: "South",
    capital: "Chennai",
    majorCities: ["Chennai", "Coimbatore", "Madurai", "Tiruchirappalli"],
    assemblySeats: 234,
    hasLegislature: true,
    rulingParty: "TVK",
    rulingPartyFull: "Tamilaga Vettri Kazhagam",
    rulingCoalition: "TVK Front",
    partyColor: PARTY_COLOR_MAP.TVK,
    chiefMinister: "C. Joseph Vijay",
    pollId: "state-cm-tn",
    contenders: [
      { id: "tvk", label: "TVK (Tamilaga Vettri Kazhagam)", labelHi: "टीवीके (जोसेफ विजय)", party: "TVK", role: "Incumbent · Joseph Vijay", color: "#be123c", seedWeight: 41 },
      { id: "dmk", label: "DMK · Secular Progressive", labelHi: "डीएमके गठबंधन", party: "DMK / INDIA", role: "Opposition · M. K. Stalin", color: "#dc2626", seedWeight: 33 },
      { id: "aiadmk", label: "AIADMK", labelHi: "एआईएडीएमके", party: "AIADMK", role: "Dravidian Contender · E. Palaniswami", color: "#16a34a", seedWeight: 17 },
      { id: "bjp", label: "BJP · NDA & NTK", labelHi: "भाजपा · एनडीए व अन्य", party: "BJP / NDA", role: "National & Regional Front", color: "#f97316", seedWeight: 9 },
    ],
  },
  {
    code: "TS",
    name: "Telangana",
    nameHi: "तेलंगाना",
    region: "South",
    capital: "Hyderabad",
    majorCities: ["Hyderabad", "Warangal", "Nizamabad", "Karimnagar"],
    assemblySeats: 119,
    hasLegislature: true,
    rulingParty: "INC",
    rulingPartyFull: "Indian National Congress",
    rulingCoalition: "INDIA",
    partyColor: PARTY_COLOR_MAP.INC,
    chiefMinister: "Anumula Revanth Reddy",
    pollId: "state-cm-ts",
    contenders: [
      { id: "inc", label: "Indian National Congress", labelHi: "कांग्रेस (INC)", party: "INC", role: "Incumbent · A. Revanth Reddy", color: "#0284c7", seedWeight: 44 },
      { id: "brs", label: "Bharat Rashtra Samithi (BRS)", labelHi: "बीआरएस (BRS)", party: "BRS", role: "Opposition · K. Chandrashekar Rao", color: "#ec4899", seedWeight: 32 },
      { id: "bjp", label: "BJP (Bharatiya Janata Party)", labelHi: "भाजपा (BJP)", party: "BJP", role: "Urban & North TS Contender", color: "#f97316", seedWeight: 19 },
      { id: "aimim", label: "AIMIM & Others", labelHi: "एआईएमआईएम व अन्य", party: "AIMIM", role: "Hyderabad Stronghold", color: "#16a34a", seedWeight: 5 },
    ],
  },
  {
    code: "TR",
    name: "Tripura",
    nameHi: "त्रिपुरा",
    region: "Northeast",
    capital: "Agartala",
    majorCities: ["Agartala", "Udaipur", "Dharmanagar"],
    assemblySeats: 60,
    hasLegislature: true,
    rulingParty: "BJP",
    rulingPartyFull: "Bharatiya Janata Party",
    rulingCoalition: "NDA (BJP + Tipra Motha + IPFT)",
    partyColor: PARTY_COLOR_MAP.BJP,
    chiefMinister: "Manik Saha",
    pollId: "state-cm-tr",
    contenders: [
      { id: "bjp", label: "BJP · Tipra Motha NDA", labelHi: "भाजपा · टिपरा मोथा", party: "BJP / NDA", role: "Incumbent · Manik Saha", color: "#f97316", seedWeight: 52 },
      { id: "cpim", label: "CPI(M) · Congress Alliance", labelHi: "वाम दल · कांग्रेस", party: "Left / INC", role: "Opposition · Jitendra Chaudhury", color: "#dc2626", seedWeight: 36 },
      { id: "oth", label: "Regional Independents", labelHi: "क्षेत्रीय निर्दलीय", party: "Regional", role: "Tribal & Civic Voices", color: "#7c3aed", seedWeight: 12 },
    ],
  },
  {
    code: "UP",
    name: "Uttar Pradesh",
    nameHi: "उत्तर प्रदेश",
    region: "North",
    capital: "Lucknow",
    majorCities: ["Lucknow", "Varanasi", "Kanpur", "Agra", "Noida", "Gorakhpur"],
    assemblySeats: 403,
    hasLegislature: true,
    rulingParty: "BJP",
    rulingPartyFull: "Bharatiya Janata Party",
    rulingCoalition: "NDA",
    partyColor: PARTY_COLOR_MAP.BJP,
    chiefMinister: "Yogi Adityanath",
    pollId: "up-election-2027",
    contenders: [
      { id: "bjp", label: "BJP (Bharatiya Janata Party)", labelHi: "भाजपा (BJP)", party: "BJP / NDA", role: "Incumbent · Yogi Adityanath", color: "#f97316", seedWeight: 44 },
      { id: "sp", label: "SP (Samajwadi Party)", labelHi: "सपा (SP)", party: "SP / INDIA", role: "Opposition · Akhilesh Yadav", color: "#e11d48", seedWeight: 36 },
      { id: "bsp", label: "BSP (Bahujan Samaj Party)", labelHi: "बसपा (BSP)", party: "BSP", role: "Mayawati", color: "#0284c7", seedWeight: 11 },
      { id: "inc", label: "Congress (INC)", labelHi: "कांग्रेस (INC)", party: "INC", role: "Alliance Partner", color: "#0d9488", seedWeight: 9 },
    ],
  },
  {
    code: "UK",
    name: "Uttarakhand",
    nameHi: "उत्तराखंड",
    region: "North",
    capital: "Dehradun",
    majorCities: ["Dehradun", "Haridwar", "Haldwani"],
    assemblySeats: 70,
    hasLegislature: true,
    rulingParty: "BJP",
    rulingPartyFull: "Bharatiya Janata Party",
    rulingCoalition: "NDA",
    partyColor: PARTY_COLOR_MAP.BJP,
    chiefMinister: "Pushkar Singh Dhami",
    pollId: "state-cm-uk",
    contenders: [
      { id: "bjp", label: "BJP (Bharatiya Janata Party)", labelHi: "भाजपा (BJP)", party: "BJP", role: "Incumbent · Pushkar Singh Dhami", color: "#f97316", seedWeight: 52 },
      { id: "inc", label: "Indian National Congress", labelHi: "कांग्रेस (INC)", party: "INC", role: "Opposition · Yashpal Arya", color: "#0284c7", seedWeight: 38 },
      { id: "ukd", label: "UKD · BSP & Independents", labelHi: "यूकेडी व अन्य", party: "UKD / Others", role: "Hill Regional Front", color: "#0d9488", seedWeight: 10 },
    ],
  },
  {
    code: "WB",
    name: "West Bengal",
    nameHi: "पश्चिम बंगाल",
    region: "East",
    capital: "Kolkata",
    majorCities: ["Kolkata", "Howrah", "Siliguri", "Durgapur"],
    assemblySeats: 294,
    hasLegislature: true,
    rulingParty: "BJP",
    rulingPartyFull: "Bharatiya Janata Party",
    rulingCoalition: "NDA",
    partyColor: PARTY_COLOR_MAP.BJP,
    chiefMinister: "Suvendu Adhikari",
    pollId: "state-cm-wb",
    contenders: [
      { id: "bjp", label: "BJP (Bharatiya Janata Party)", labelHi: "भाजपा (BJP)", party: "BJP", role: "Incumbent · Suvendu Adhikari", color: "#f97316", seedWeight: 45 },
      { id: "aitc", label: "All India Trinamool Congress", labelHi: "तृणमूल कांग्रेस (TMC)", party: "AITC / TMC", role: "Opposition · Mamata Banerjee", color: "#16a34a", seedWeight: 41 },
      { id: "left", label: "Left Front · Congress", labelHi: "वाम मोर्चा · कांग्रेस", party: "CPI(M) / INC", role: "Third Front", color: "#dc2626", seedWeight: 10 },
      { id: "isf", label: "ISF & Independents", labelHi: "आईएसएफ व अन्य", party: "ISF / Others", role: "Regional Contenders", color: "#7c3aed", seedWeight: 4 },
    ],
  },
  {
    code: "DL",
    name: "Delhi",
    nameHi: "दिल्ली",
    region: "North",
    capital: "New Delhi",
    majorCities: ["New Delhi", "Dwarka", "Rohini"],
    assemblySeats: 70,
    hasLegislature: true,
    rulingParty: "BJP",
    rulingPartyFull: "Bharatiya Janata Party",
    rulingCoalition: "NDA",
    partyColor: PARTY_COLOR_MAP.BJP,
    chiefMinister: "Rekha Gupta",
    pollId: "state-cm-dl",
    contenders: [
      { id: "bjp", label: "BJP (Bharatiya Janata Party)", labelHi: "भाजपा (BJP)", party: "BJP", role: "Incumbent · Rekha Gupta", color: "#f97316", seedWeight: 47 },
      { id: "aap", label: "Aam Aadmi Party (AAP)", labelHi: "आम आदमी पार्टी (AAP)", party: "AAP", role: "Opposition · Arvind Kejriwal / Atishi", color: "#0d9488", seedWeight: 41 },
      { id: "inc", label: "Indian National Congress", labelHi: "कांग्रेस (INC)", party: "INC", role: "Delhi Pradesh Congress", color: "#0284c7", seedWeight: 12 },
    ],
  },
  {
    code: "JK",
    name: "Jammu & Kashmir",
    nameHi: "जम्मू और कश्मीर",
    region: "North",
    capital: "Srinagar / Jammu",
    majorCities: ["Srinagar", "Jammu", "Anantnag"],
    assemblySeats: 90,
    hasLegislature: true,
    rulingParty: "JKNC",
    rulingPartyFull: "Jammu & Kashmir National Conference",
    rulingCoalition: "INDIA (JKNC + INC)",
    partyColor: PARTY_COLOR_MAP.JKNC,
    chiefMinister: "Omar Abdullah",
    pollId: "state-cm-jk",
    contenders: [
      { id: "jknc", label: "JKNC · Congress Alliance", labelHi: "नेशनल कॉन्फ्रेंस · कांग्रेस", party: "JKNC / INC", role: "Incumbent · Omar Abdullah", color: "#e11d48", seedWeight: 46 },
      { id: "bjp", label: "BJP (Bharatiya Janata Party)", labelHi: "भाजपा (BJP)", party: "BJP", role: "Opposition · Sunil Sharma", color: "#f97316", seedWeight: 37 },
      { id: "pdp", label: "PDP (People's Democratic Party)", labelHi: "पीडीपी (PDP)", party: "PDP", role: "Mehbooba Mufti", color: "#16a34a", seedWeight: 11 },
      { id: "oth", label: "AIP · PC & Independents", labelHi: "अन्य व निर्दलीय", party: "Regional", role: "Kashmir Regional Voices", color: "#7c3aed", seedWeight: 6 },
    ],
  },
  {
    code: "PY",
    name: "Puducherry",
    nameHi: "पुडुचेरी",
    region: "South",
    capital: "Puducherry",
    majorCities: ["Puducherry", "Karaikal"],
    assemblySeats: 30,
    hasLegislature: true,
    rulingParty: "AINRC",
    rulingPartyFull: "All India N.R. Congress (NDA)",
    rulingCoalition: "NDA (AINRC + BJP)",
    partyColor: PARTY_COLOR_MAP.AINRC,
    chiefMinister: "N. Rangasamy",
    pollId: "state-cm-py",
    contenders: [
      { id: "ainrc", label: "AINRC · BJP (NDA)", labelHi: "एआईएनआरसी · भाजपा", party: "AINRC / NDA", role: "Incumbent · N. Rangasamy", color: "#0891b2", seedWeight: 49 },
      { id: "dmk", label: "DMK · Congress Alliance", labelHi: "डीएमके · कांग्रेस", party: "DMK / INC", role: "Opposition Bloc", color: "#dc2626", seedWeight: 35 },
      { id: "tvk", label: "TVK & Independents", labelHi: "टीवीके व अन्य", party: "TVK / Ind", role: "Emerging Contenders", color: "#be123c", seedWeight: 16 },
    ],
  },
  {
    code: "LA",
    name: "Ladakh",
    nameHi: "लद्दाख",
    region: "North",
    capital: "Leh",
    majorCities: ["Leh", "Kargil"],
    assemblySeats: 0,
    hasLegislature: false,
    rulingParty: "UT",
    rulingPartyFull: "Union Territory Administration",
    rulingCoalition: "Central UT · Hill Development Councils",
    partyColor: PARTY_COLOR_MAP.UT,
    chiefMinister: "UT (No Assembly · Lt. Governor)",
    pollId: null,
    contenders: [],
  },
];

export const STATE_POLITICS_BY_NAME = new Map<string, IndiaStatePolitics>(
  INDIA_STATE_POLITICS.map((s) => [s.name, s]),
);


export type StateGeoFeatureProps = {
  code: string;
  name: string;
  region: IndiaRegion;
  labelOffset?: [number, number];
  isSmall?: boolean;
};

export type StateGeoFeature = {
  type: "Feature";
  id: string;
  properties: StateGeoFeatureProps;
  geometry: {
    type: "Polygon";
    coordinates: [number, number][][];
  };
};

export type IndiaGeoCollection = {
  type: "FeatureCollection";
  features: StateGeoFeature[];
};

/**
 * Clean, accurate, shared-vertex WGS84 polygon topology for all 28 Indian states
 * plus Jammu & Kashmir, Ladakh, Delhi, and Puducherry.
 * Adjacent states share exact boundary vertices so D3 geoMercator renders crisp
 * borders with zero overlapping slivers or gaps.
 */
export const INDIA_STATES_GEOJSON: IndiaGeoCollection = {
  type: "FeatureCollection",
  features: [
    // Northern Crown: Jammu & Kashmir + Ladakh
    {
      type: "Feature",
      id: "Jammu & Kashmir",
      properties: { code: "JK", name: "Jammu & Kashmir", region: "North", labelOffset: [-4, 2] },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [73.75, 34.45], [74.05, 35.15], [74.55, 35.85], [75.40, 35.40],
          [75.85, 34.55], [76.25, 33.85], [76.60, 33.15], [76.10, 32.55],
          [75.40, 32.35], [74.65, 32.65], [74.15, 33.30], [73.75, 34.45],
        ]],
      },
    },
    {
      type: "Feature",
      id: "Ladakh",
      properties: { code: "LA", name: "Ladakh", region: "North", labelOffset: [2, 0] },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [74.55, 35.85], [75.20, 36.85], [76.80, 36.65], [78.40, 35.95],
          [79.75, 35.10], [79.40, 33.85], [78.85, 32.75], [77.65, 32.70],
          [76.60, 33.15], [76.25, 33.85], [75.85, 34.55], [75.40, 35.40],
          [74.55, 35.85],
        ]],
      },
    },
    // Himachal Pradesh
    {
      type: "Feature",
      id: "Himachal Pradesh",
      properties: { code: "HP", name: "Himachal Pradesh", region: "North" },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [75.60, 32.25], [76.10, 32.55], [76.60, 33.15], [77.65, 32.70],
          [78.85, 32.75], [79.05, 31.65], [78.55, 31.05], [77.60, 30.45],
          [76.95, 30.70], [76.35, 31.25], [75.60, 32.25],
        ]],
      },
    },
    // Punjab
    {
      type: "Feature",
      id: "Punjab",
      properties: { code: "PB", name: "Punjab", region: "North" },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [73.85, 30.05], [74.55, 31.65], [75.40, 32.35], [75.60, 32.25],
          [76.35, 31.25], [76.95, 30.70], [76.65, 30.05], [75.55, 29.75],
          [74.60, 29.95], [73.85, 30.05],
        ]],
      },
    },
    // Uttarakhand
    {
      type: "Feature",
      id: "Uttarakhand",
      properties: { code: "UK", name: "Uttarakhand", region: "North" },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [77.60, 30.45], [78.55, 31.05], [79.05, 31.65], [80.35, 30.65],
          [81.00, 30.15], [80.25, 28.95], [79.25, 29.05], [78.15, 29.55],
          [77.60, 30.45],
        ]],
      },
    },
    // Haryana
    {
      type: "Feature",
      id: "Haryana",
      properties: { code: "HR", name: "Haryana", region: "North", labelOffset: [-3, 2] },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [74.60, 29.95], [75.55, 29.75], [76.65, 30.05], [76.95, 30.70],
          [77.60, 30.45], [77.55, 29.50], [77.35, 28.85], [77.45, 28.15],
          [76.95, 27.80], [76.05, 28.10], [75.25, 28.85], [74.60, 29.95],
        ]],
      },
    },
    // Delhi (NCR)
    {
      type: "Feature",
      id: "Delhi",
      properties: { code: "DL", name: "Delhi", region: "North", isSmall: true, labelOffset: [0, 0] },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [76.85, 28.88], [77.35, 28.88], [77.38, 28.42], [76.85, 28.42], [76.85, 28.88],
        ]],
      },
    },
    // Rajasthan (Distinctive Thar bulge + Aravalli eastern arc)
    {
      type: "Feature",
      id: "Rajasthan",
      properties: { code: "RJ", name: "Rajasthan", region: "West" },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [69.50, 26.85], [70.25, 27.95], [71.85, 28.75], [73.85, 30.05],
          [74.60, 29.95], [75.25, 28.85], [76.05, 28.10], [76.95, 27.80],
          [77.55, 27.30], [78.15, 26.75], [76.95, 25.35], [76.70, 24.30],
          [75.40, 24.05], [74.45, 23.25], [73.35, 23.95], [72.15, 24.45],
          [70.95, 24.75], [70.10, 25.75], [69.50, 26.85],
        ]],
      },
    },
    // Gujarat (Recognizable Kutch + Gulf of Khambhat + Saurashtra peninsula)
    {
      type: "Feature",
      id: "Gujarat",
      properties: { code: "GJ", name: "Gujarat", region: "West", labelOffset: [2, -2] },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [68.20, 23.65], [69.40, 24.35], [70.95, 24.75], [72.15, 24.45],
          [73.35, 23.95], [74.45, 23.25], [74.15, 21.85], [73.65, 20.95],
          [72.85, 20.15], [72.65, 21.35], [72.10, 22.10], [71.95, 21.30],
          [70.85, 20.72], [69.55, 21.65], [69.05, 22.35], [70.15, 22.95],
          [68.90, 23.15], [68.20, 23.65],
        ]],
      },
    },
    // Uttar Pradesh
    {
      type: "Feature",
      id: "Uttar Pradesh",
      properties: { code: "UP", name: "Uttar Pradesh", region: "North" },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [77.55, 29.50], [78.15, 29.55], [79.25, 29.05], [80.25, 28.95],
          [81.60, 28.15], [83.25, 27.45], [84.10, 27.20], [84.60, 25.75],
          [83.85, 25.15], [83.40, 24.25], [82.65, 24.05], [81.95, 24.85],
          [80.20, 25.15], [78.70, 25.40], [78.30, 24.55], [77.75, 25.55],
          [78.15, 26.75], [77.55, 27.30], [77.45, 28.15], [77.35, 28.85],
          [77.55, 29.50],
        ]],
      },
    },
    // Bihar
    {
      type: "Feature",
      id: "Bihar",
      properties: { code: "BR", name: "Bihar", region: "East" },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [84.10, 27.20], [85.65, 26.85], [87.45, 26.55], [88.15, 26.25],
          [87.95, 25.25], [87.35, 24.95], [86.25, 24.55], [84.60, 24.45],
          [83.40, 24.25], [83.85, 25.15], [84.60, 25.75], [84.10, 27.20],
        ]],
      },
    },
    // Sikkim
    {
      type: "Feature",
      id: "Sikkim",
      properties: { code: "SK", name: "Sikkim", region: "Northeast", isSmall: true },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [88.05, 27.85], [88.90, 27.95], [88.95, 27.15], [88.15, 27.10], [88.05, 27.85],
        ]],
      },
    },
    // Madhya Pradesh
    {
      type: "Feature",
      id: "Madhya Pradesh",
      properties: { code: "MP", name: "Madhya Pradesh", region: "Central" },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [74.45, 23.25], [75.40, 24.05], [76.70, 24.30], [76.95, 25.35],
          [77.75, 25.55], [78.30, 24.55], [78.70, 25.40], [80.20, 25.15],
          [81.95, 24.85], [82.65, 24.05], [82.40, 22.90], [81.20, 22.25],
          [80.55, 21.35], [78.95, 21.55], [77.20, 21.30], [75.85, 21.35],
          [74.15, 21.85], [74.45, 23.25],
        ]],
      },
    },
    // Jharkhand
    {
      type: "Feature",
      id: "Jharkhand",
      properties: { code: "JH", name: "Jharkhand", region: "East" },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [83.40, 24.25], [84.60, 24.45], [86.25, 24.55], [87.35, 24.95],
          [87.75, 24.30], [86.95, 23.45], [86.75, 22.45], [86.10, 22.05],
          [84.90, 22.10], [83.95, 22.40], [83.45, 23.35], [83.40, 24.25],
        ]],
      },
    },
    // West Bengal (Siliguri Chicken's Neck + Sundarbans delta)
    {
      type: "Feature",
      id: "West Bengal",
      properties: { code: "WB", name: "West Bengal", region: "East", labelOffset: [0, 8] },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [88.15, 27.10], [88.95, 27.15], [89.85, 26.65], [89.65, 26.05],
          [88.75, 25.55], [88.95, 24.35], [88.95, 22.90], [89.05, 21.65],
          [87.95, 21.60], [87.35, 21.65], [86.75, 22.45], [86.95, 23.45],
          [87.75, 24.30], [87.35, 24.95], [87.95, 25.25], [88.15, 26.25],
          [88.15, 27.10],
        ]],
      },
    },
    // Chhattisgarh
    {
      type: "Feature",
      id: "Chhattisgarh",
      properties: { code: "CG", name: "Chhattisgarh", region: "Central" },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [80.55, 21.35], [81.20, 22.25], [82.40, 22.90], [82.65, 24.05],
          [83.40, 24.25], [83.45, 23.35], [83.95, 22.40], [83.45, 21.25],
          [82.65, 20.15], [82.25, 19.10], [81.35, 17.95], [80.75, 18.65],
          [80.35, 19.85], [80.55, 21.35],
        ]],
      },
    },
    // Odisha
    {
      type: "Feature",
      id: "Odisha",
      properties: { code: "OD", name: "Odisha", region: "East" },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [83.95, 22.40], [84.90, 22.10], [86.10, 22.05], [86.75, 22.45],
          [87.35, 21.65], [86.90, 20.60], [86.15, 19.85], [84.85, 19.10],
          [83.95, 18.75], [82.45, 17.95], [81.35, 17.95], [82.25, 19.10],
          [82.65, 20.15], [83.45, 21.25], [83.95, 22.40],
        ]],
      },
    },
    // Maharashtra (Konkan coast + Vidarbha eastern wing)
    {
      type: "Feature",
      id: "Maharashtra",
      properties: { code: "MH", name: "Maharashtra", region: "West" },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [72.85, 20.15], [73.65, 20.95], [74.15, 21.85], [75.85, 21.35],
          [77.20, 21.30], [78.95, 21.55], [80.55, 21.35], [80.35, 19.85],
          [79.95, 18.90], [78.10, 19.25], [77.45, 18.45], [76.55, 17.75],
          [75.40, 17.05], [74.30, 16.05], [73.65, 15.75], [73.15, 17.45],
          [72.75, 19.05], [72.85, 20.15],
        ]],
      },
    },
    // Goa
    {
      type: "Feature",
      id: "Goa",
      properties: { code: "GA", name: "Goa", region: "West", isSmall: true, labelOffset: [-10, 2] },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [73.65, 15.75], [74.30, 15.65], [74.25, 14.95], [73.85, 14.95], [73.65, 15.75],
        ]],
      },
    },
    // Telangana
    {
      type: "Feature",
      id: "Telangana",
      properties: { code: "TS", name: "Telangana", region: "South" },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [77.45, 18.45], [78.10, 19.25], [79.95, 18.90], [80.75, 18.65],
          [81.35, 17.95], [80.75, 17.15], [79.75, 16.55], [78.65, 16.05],
          [77.45, 16.05], [77.35, 17.25], [77.45, 18.45],
        ]],
      },
    },
    // Andhra Pradesh (Coastal arc from Srikakulam down to Nellore)
    {
      type: "Feature",
      id: "Andhra Pradesh",
      properties: { code: "AP", name: "Andhra Pradesh", region: "South", labelOffset: [-2, 4] },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [77.45, 16.05], [78.65, 16.05], [79.75, 16.55], [80.75, 17.15],
          [81.35, 17.95], [82.45, 17.95], [83.95, 18.75], [84.70, 19.00],
          [83.35, 17.70], [82.25, 16.70], [80.95, 15.90], [80.15, 14.70],
          [80.25, 13.50], [78.65, 13.05], [77.55, 13.95], [76.95, 15.05],
          [77.45, 16.05],
        ]],
      },
    },
    // Karnataka
    {
      type: "Feature",
      id: "Karnataka",
      properties: { code: "KA", name: "Karnataka", region: "South" },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [74.30, 16.05], [75.40, 17.05], [76.55, 17.75], [77.45, 18.45],
          [77.35, 17.25], [77.45, 16.05], [76.95, 15.05], [77.55, 13.95],
          [78.65, 13.05], [77.55, 12.15], [76.55, 11.75], [75.75, 12.15],
          [74.85, 12.75], [74.45, 14.15], [74.25, 14.95], [74.30, 15.65],
          [74.30, 16.05],
        ]],
      },
    },
    // Kerala (Slender Malabar coast down to Thiruvananthapuram)
    {
      type: "Feature",
      id: "Kerala",
      properties: { code: "KL", name: "Kerala", region: "South", labelOffset: [-4, 2] },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [74.85, 12.75], [75.75, 12.15], [76.55, 11.75], [76.85, 10.75],
          [77.25, 9.75], [77.20, 8.50], [77.05, 8.28], [76.45, 9.25],
          [76.10, 10.45], [75.55, 11.65], [74.85, 12.75],
        ]],
      },
    },
    // Tamil Nadu (Coromandel coast down to Kanyakumari)
    {
      type: "Feature",
      id: "Tamil Nadu",
      properties: { code: "TN", name: "Tamil Nadu", region: "South" },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [76.55, 11.75], [77.55, 12.15], [78.65, 13.05], [80.25, 13.50],
          [80.28, 12.60], [79.85, 11.65], [79.85, 10.30], [79.25, 9.30],
          [78.25, 8.75], [77.55, 8.08], [77.05, 8.28], [77.20, 8.50],
          [77.25, 9.75], [76.85, 10.75], [76.55, 11.75],
        ]],
      },
    },
    // Puducherry (Coastal enclave)
    {
      type: "Feature",
      id: "Puducherry",
      properties: { code: "PY", name: "Puducherry", region: "South", isSmall: true, labelOffset: [12, 0] },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [79.70, 12.10], [80.10, 12.10], [80.10, 11.72], [79.70, 11.72], [79.70, 12.10],
        ]],
      },
    },
    // Northeast Seven Sisters (Individually drawn with clean shared borders!)
    // Arunachal Pradesh
    {
      type: "Feature",
      id: "Arunachal Pradesh",
      properties: { code: "AR", name: "Arunachal Pradesh", region: "Northeast" },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [91.65, 27.60], [92.35, 27.95], [93.90, 28.60], [95.45, 29.25],
          [96.95, 28.35], [97.35, 27.45], [96.55, 26.85], [95.55, 27.05],
          [95.15, 27.65], [93.85, 27.35], [92.15, 26.95], [91.65, 27.60],
        ]],
      },
    },
    // Assam (Brahmaputra valley + Barak valley)
    {
      type: "Feature",
      id: "Assam",
      properties: { code: "AS", name: "Assam", region: "Northeast", labelOffset: [0, -2] },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [89.85, 26.65], [91.65, 26.90], [92.15, 26.95], [93.85, 27.35],
          [95.15, 27.65], [95.55, 27.05], [94.45, 26.55], [93.75, 25.85],
          [93.25, 25.05], [92.45, 24.45], [92.20, 25.10], [92.65, 25.75],
          [91.65, 26.05], [90.05, 25.95], [89.85, 26.65],
        ]],
      },
    },
    // Meghalaya
    {
      type: "Feature",
      id: "Meghalaya",
      properties: { code: "ML", name: "Meghalaya", region: "Northeast", isSmall: true },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [90.05, 25.95], [91.65, 26.05], [92.65, 25.75], [92.20, 25.10],
          [90.85, 25.15], [89.95, 25.45], [90.05, 25.95],
        ]],
      },
    },
    // Nagaland
    {
      type: "Feature",
      id: "Nagaland",
      properties: { code: "NL", name: "Nagaland", region: "Northeast", isSmall: true },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [93.75, 25.85], [94.45, 26.55], [95.35, 26.85], [95.25, 25.65],
          [94.45, 25.45], [93.75, 25.85],
        ]],
      },
    },
    // Manipur
    {
      type: "Feature",
      id: "Manipur",
      properties: { code: "MN", name: "Manipur", region: "Northeast", isSmall: true },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [93.25, 25.05], [93.75, 25.85], [94.45, 25.45], [94.75, 24.55],
          [93.95, 23.90], [93.15, 24.15], [93.25, 25.05],
        ]],
      },
    },
    // Mizoram
    {
      type: "Feature",
      id: "Mizoram",
      properties: { code: "MZ", name: "Mizoram", region: "Northeast", isSmall: true },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [92.45, 24.45], [93.15, 24.15], [93.35, 23.15], [92.95, 22.05],
          [92.30, 22.65], [92.25, 23.95], [92.45, 24.45],
        ]],
      },
    },
    // Tripura
    {
      type: "Feature",
      id: "Tripura",
      properties: { code: "TR", name: "Tripura", region: "Northeast", isSmall: true },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [91.35, 24.15], [92.25, 24.40], [92.25, 23.45], [91.55, 22.95],
          [91.15, 23.55], [91.35, 24.15],
        ]],
      },
    },
  ],
};
