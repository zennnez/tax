/* Auto-extracted from excel.py (COMMON_REPLACEMENTS, SPECIAL_REPLACEMENTS, COMMON_REMOVALS, COLONIES). */
(function (root) {
  const DATA = {
 "replacements": [
  [
   "\\bKHASRA(\\s+NO\\b\\.?)?",
   "KHASRA"
  ],
  [
   "\\bPLOT(\\s+NO\\b\\.?)?",
   "PLOT"
  ],
  [
   "\\bGALI(\\s+NO\\b\\.?)?",
   "GALI"
  ],
  [
   "\\bHOUSE(\\s+NO\\b\\.?)?",
   "HOUSE"
  ],
  [
   "\\bH(\\s+NO\\b\\.?)?",
   "HOUSE"
  ],
  [
   "\\bBLK\\b",
   "BLOCK"
  ],
  [
   "\\bBLCK\\b",
   "BLOCK"
  ],
  [
   "\\bRD\\b",
   "ROAD"
  ],
  [
   "\\bST\\b",
   "STREET"
  ],
  [
   "\\bFLR\\b",
   "FLOOR"
  ],
  [
   "\\bGF\\b",
   "GROUND FLOOR"
  ],
  [
   "\\bFF\\b",
   "FIRST FLOOR"
  ],
  [
   "SHOP\\s*NO",
   "SHOP"
  ],
  [
   "KH\\s*NO",
   "KHASRA"
  ],
  [
   "AZAD\\s*PUR",
   "AZADPUR"
  ],
  [
   "SARAI\\s*PIPAL\\s*THALA",
   "SARAI PIPAL THALLA"
  ],
  [
   "MAJLIS\\s*PARK",
   "MAJLIS PARK"
  ],
  [
   "SUBZI\\s*MANDI",
   "SUBZI MANDI"
  ],
  [
   "\\bSABZI\\b",
   "SUBZI"
  ]
 ],
 "special": [
  [
   "STATE:-DELHI,\\s*PIN:-(\\d+)",
   "DELHI \\1"
  ],
  [
   "STATE:-DELHI\\s*,\\s*PIN:-(\\d+)",
   "DELHI \\1"
  ],
  [
   "STATE:-DELHI\\s+PIN:-(\\d+)",
   "DELHI \\1"
  ],
  [
   "STATE:-,\\s*PIN:-(\\d+)",
   "\\1"
  ],
  [
   "STATE:-\\s*,\\s*PIN:-(\\d+)",
   "\\1"
  ],
  [
   "STATE:-\\s*PIN:-(\\d+)",
   "\\1"
  ]
 ],
 "removals": [
  "\\bNEW\\s+DELHI\\b",
  "\\bCITY\\b",
  "\\bSHOP\\b",
  "\\bHOUSE\\b",
  "\\bPLOT\\b",
  "\\bKHASRA\\b",
  "\\bGALI\\b",
  "\\bBLOCK\\b",
  "\\bROAD\\b",
  "\\bSTREET\\b",
  "\\bFLOOR\\b",
  "\\bGROUND\\b",
  "\\bFIRST\\b",
  "\\bSECOND\\b"
 ],
 "colonies": [
  [
   "adarsh nagar extn",
   "ADARSH NAGAR EXTENSION"
  ],
  [
   "adarsh nagar",
   "ADARSH NAGAR"
  ],
  [
   "ajit",
   "AJIT VIHAR, BURARI"
  ],
  [
   "ambedkar",
   "AMBEDKAR NAGAR (JAHANGIRPURI)"
  ],
  [
   "ambey",
   "AMBEY GARDEN"
  ],
  [
   "amrit",
   "AMRIT VIHAR, BURARI"
  ],
  [
   "arya",
   "ARYA PURA"
  ],
  [
   "asha",
   "ASHA VIHAR, KAMAL PUR, BURARI"
  ],
  [
   "azad pur",
   "AZAD PUR"
  ],
  [
   "azadpur",
   "AZAD PUR"
  ],
  [
   "azad palace",
   "AZAD PALACE, BURARI"
  ],
  [
   "baba",
   "BABA NAGAR/COLONY, BURARI"
  ],
  [
   "badli extn",
   "BADLI EXTN."
  ],
  [
   "badli village",
   "BADLI VILLAGE"
  ],
  [
   "badli",
   "BADLI"
  ],
  [
   "balswa jahangir",
   "BALSWA JAHAGIRPUR"
  ],
  [
   "bhalswa jahangir",
   "BALSWA JAHAGIRPUR"
  ],
  [
   "banarsi",
   "BANARSI DAS ESTATE"
  ],
  [
   "bangali",
   "BANGALI COLONY"
  ],
  [
   "bengali",
   "BENGALI COLONY"
  ],
  [
   "bhagat singh park extn",
   "BHAGAT SINGH PARK EXTN. SIRASPUR VILL."
  ],
  [
   "bhagat",
   "BHAGAT SINGH PARK"
  ],
  [
   "bhagwan",
   "BHAGWAN PARK, JHARODA MAJRA"
  ],
  [
   "bhai",
   "BHAI PARMANAND NAGAR"
  ],
  [
   "bhalswa dairy",
   "BHAISWA DAIRY"
  ],
  [
   "bhalaswa",
   "BHALASWA VILLAGE"
  ],
  [
   "bharaula",
   "BHARAULA"
  ],
  [
   "chandan park",
   "CHANDAN PARK"
  ],
  [
   "chandan vihar west",
   "CHANDEN VIHAR, WEST SANT NAGAR"
  ],
  [
   "chandan vihar burari",
   "CHANDAN VIHAR, BURARI"
  ],
  [
   "christian",
   "CHRISTIAN COLONY"
  ],
  [
   "commercial complex",
   "AZADPUR COMMERCIAL COMPLEX"
  ],
  [
   "depanshu",
   "DEEPANSU COLONY SANT NAGAR BURARI,DELHI (REG. NO. 977)"
  ],
  [
   "dhaka johar",
   "DHAKA JOHAR NEAR DR. MUKHERJEE NAGAR"
  ],
  [
   "dhaka",
   "DHAKA"
  ],
  [
   "dheerpur",
   "DHIRPUR VILLAGE"
  ],
  [
   "dhirpur",
   "DHIRPUR VILLAGE"
  ],
  [
   "kadi extended kushak no 1",
   "EXTENDED ABADI OF KUSHAK NO-1, VILLAGE KADIPUR, DELHI-36 (REG. NO. 17-ELD)"
  ],
  [
   "gandhi",
   "GANDHI VIHAR"
  ],
  [
   "garhi",
   "GARHI KHASRU"
  ],
  [
   "gopal pur extn",
   "GOPAL PUR EXTN"
  ],
  [
   "gopal nagar",
   "GOPAL NAGAR"
  ],
  [
   "guru nanak dev colony",
   "GURU NANAK DEV COLONY BHALSWA DAIRY DELHI-42 (REG. NO. 778)"
  ],
  [
   "guru nanak industrial",
   "GURU NANAK INDUSTRIAL AREA MAIN BAWANA RD. SAMAIPUR, DELHI-42 (REG. NO. 1407)"
  ],
  [
   "guru teg",
   "GURU TEG BAHADUR NAGAR"
  ],
  [
   "gurunanank dairy",
   "GURUNANAK NAGAR BHALSWA DAIRY, DELHI (REG. NO. 1348)"
  ],
  [
   "gulabi",
   "GULABI BAGH, MALKA GANJ"
  ],
  [
   "hakikat",
   "HAKIKAT NAGAR"
  ],
  [
   "hardev",
   "HARDEV NAGAR, JHARODA MAJRA EXTN."
  ],
  [
   "harijan basti",
   "HARIJJAN BASTI, JHARODA MAJRA, BURARI"
  ],
  [
   "harijan colony",
   "HARIJAN COLONY (OUTRAM LINES)"
  ],
  [
   "harijan siraspur",
   "HARIJAN BASTI,SIRASPUR, SAMAIPUR BADLI, DELHI-42 (REG. NO. 642)"
  ],
  [
   "harit",
   "HARIT VIHAR, BURARI"
  ],
  [
   "himgiri",
   "HIMGIRI ENCLAVE, BURARI ROAD, DELHI-84 (REG. NO. 151)"
  ],
  [
   "himgiri  mukand",
   "HIMGIRI ENCLAVE, MUKANDPUR"
  ],
  [
   "hudson",
   "HUDSON LINE (KINGSWAY)"
  ],
  [
   "ibrahim",
   "IBRAHIMPUR"
  ],
  [
   "ibraminpur extn",
   "IBRAHIMPUR EXTN"
  ],
  [
   "inder amrit",
   "INDER PRASTHA, AMRIT VIHAR, BURARI"
  ],
  [
   "inder nathu",
   "INDRAPRASTHA COLONY, NATHU PURA"
  ],
  [
   "indira vihar",
   "INDIRA VIHAR"
  ],
  [
   "indira vikas",
   "INDIRA VIKAS COLONY"
  ],
  [
   "indira nagar",
   "INDIRA NAGAR"
  ],
  [
   "indraprasta",
   "INDRAPRASTA COLONY, PART - I, BURARI (REG. NO. 1368)"
  ],
  [
   "indraprastha",
   "INDRAPRASTHA COLONY PART-I, BURARI, DELHI-84 (REG. NO. 122)"
  ],
  [
   "ishwar nagar",
   "ISHWAR NAGAR EXTN.SARUP NAGAR DELHI-42 (REG. NO. 779)"
  ],
  [
   "jagatpur extn",
   "JAGATPUR EXTN"
  ],
  [
   "jagatpur",
   "JAGATPUR"
  ],
  [
   "jahangir",
   "JAHANGIRPURI"
  ],
  [
   "jeevan",
   "JEEVAN PARK"
  ],
  [
   "jharoda majra",
   "JHARODA MAJRA BURARI"
  ],
  [
   "jharoda dairy",
   "JHARODA DAIRY"
  ],
  [
   "jharoda extn",
   "JHARODA EXTN. BURARI"
  ],
  [
   "kabir",
   "KABIR BASTI"
  ],
  [
   "kadi vihar extn",
   "KADI VIHAR EXTN. DELHI 36 (REG. NO. 27-LOP)"
  ],
  [
   "kadi extn",
   "KADI PUR EXTN."
  ],
  [
   "kadi pur vihar",
   "KADI PUR VIHAR"
  ],
  [
   "kadipur",
   "KADI PUR"
  ],
  [
   "kadi pur",
   "KADI PUR"
  ],
  [
   "kadipur nangli  extn",
   "KADIPUR EXTN., NANGLI ROAD, DELHI-36 (REG. NO. 612)"
  ],
  [
   "kamal pur kamal vihar",
   "KAMAL PUR (KAMAL VIHAR)"
  ],
  [
   "kamal",
   "KAMAL PUR"
  ],
  [
   "kaushik",
   "KAUSHIK ENCLAVE, NATHU PURA"
  ],
  [
   "keshav ibrahim",
   "KESHAV NAGAR (IBRAHIMPUR)"
  ],
  [
   "keshav garhi",
   "KESHAV NAGAR, GARHI KHUSRO, BURARI, DELHI (REG. NO. 61-LOP)"
  ],
  [
   "kewal park extn",
   "KEWAL PARK EXTENSION"
  ],
  [
   "kewal park",
   "KEWAL PARK"
  ],
  [
   "libas",
   "LIBAS PUR VILLAGE"
  ],
  [
   "mahendra",
   "MAHENDRA PARK"
  ],
  [
   "mahindra",
   "MAHINDRA PARK"
  ],
  [
   "majlis",
   "MAJLIS PARK"
  ],
  [
   "malik pur",
   "MALIK PUR CHHAWANI"
  ],
  [
   "malka",
   "MALKA GUNJ"
  ],
  [
   "master",
   "MASTER MOHALLA"
  ],
  [
   "milan",
   "MILAN VIHAR"
  ],
  [
   "mohan",
   "MOHAN PARK"
  ],
  [
   "mool",
   "MOOL CHAND COLONY"
  ],
  [
   "mukand vihar",
   "MUKAND VIHAR"
  ],
  [
   "mukand",
   "MUKAND PUR"
  ],
  [
   "mukharjee",
   "MUKHARJEE NAGAR"
  ],
  [
   "mukhim",
   "MUKHIMPURA"
  ],
  [
   "mukhmul",
   "MUKHMEL PUR"
  ],
  [
   "mukim",
   "MUKIM PURA"
  ],
  [
   "mukundpur extn",
   "MUKUNDPUR EXTN., PART-1, DELHI-42 (REG. NO. 530)"
  ],
  [
   "munshi",
   "MUNSHIRAM DAIRY CLNY"
  ],
  [
   "nanak",
   "NANAK ENCLAVE"
  ],
  [
   "nangli extn",
   "NANGLI POONA EXTN."
  ],
  [
   "nangli",
   "NANGLI PUNA"
  ],
  [
   "nehru timar",
   "NEHRU VIHAR (TIMAR PUR)"
  ],
  [
   "nehru gali",
   "NEHRU GALI, BHAGAT COLONY, BURARI, SANT NAGAR, DELHI-84 (REG. NO. 87)"
  ],
  [
   "new sabzi",
   "NEW SABZI MANDI"
  ],
  [
   "new sarup",
   "NEW SARUP NAGAR"
  ],
  [
   "nirankari",
   "NIRANKRI COLONY"
  ],
  [
   "north ex",
   "NORTH-EX MODEL TOWN"
  ],
  [
   "outram",
   "OUTRAM LINES"
  ],
  [
   "panchwati",
   "PANCHWATI"
  ],
  [
   "parmanand",
   "PARMANAND NAGAR"
  ],
  [
   "parvitiya",
   "PARVITIYA ANCHAL BURARI"
  ],
  [
   "phool",
   "PHOOL BAGH PLACE ( SHASTRI PARK EXTN) NATHUPURA MODE DELHI-36 (REG. NO. 951)"
  ],
  [
   "pradeep",
   "PRADEEP VIHAR NATHUPURA MODE DELHI-36 (REG. NO. 773)"
  ],
  [
   "pradhan",
   "PRADHAN ENCLAVE, C AND D BLOCK, MAZRA BURARI, NEWDELHI-84 (REG. NO. 307)"
  ],
  [
   "prem",
   "PREM NAGAR, NATHUPURA, DELHI-84 (REG. NO. 207)"
  ],
  [
   "punjabi",
   "PUNJABI BASTI (SABJI MANDI)"
  ],
  [
   "raja vihar",
   "RAJA VIHAR (NEAR BIE)"
  ],
  [
   "rajasthan",
   "RAJASTHAN UDYOG NAGAR"
  ],
  [
   "rajeev",
   "RAJEEV NAGAR (BHALSWA DAIRY)"
  ],
  [
   "rajiv nagar",
   "RAJIV NAGAR EXTN. NEAR BHALSAWA DAIRY, DELHI-42 (REG. NO. 666)"
  ],
  [
   "rama park",
   "RAMA PARK SIRAS PUR"
  ],
  [
   "rameshwar",
   "RAMESHWAR NAGAR"
  ],
  [
   "ramgarh",
   "RAMGARH"
  ],
  [
   "rana park",
   "RANA PARK SIRASPUR"
  ],
  [
   "rishib",
   "RISHIB NAGAR MOHAN PARK"
  ],
  [
   "sabzi mandi",
   "SABZI MANDI"
  ],
  [
   "salempur",
   "SALEMPUR MAJRA BURARI"
  ],
  [
   "samey village",
   "SAMEYPUR VILLAGE"
  ],
  [
   "sangam",
   "SANGAM VIHAR AT M.B. ROAD, WAZIRABAD"
  ],
  [
   "sanjay enclave",
   "SANJAY ENCLAVE"
  ],
  [
   "sanjay gandhi",
   "SANJAY GANDHI TRANSPORT NAGAR"
  ],
  [
   "sanjay nagar",
   "SANJAY NAGAR (JAHANGIRPURI)"
  ],
  [
   "sant",
   "SANT NAGAR (BURARI)"
  ],
  [
   "sarai extn",
   "SARAI EXTENSION"
  ],
  [
   "sarai",
   "PIPALTHALA SARAI"
  ],
  [
   "saroop libas",
   "SAROOP NAGAR, LIBASPUR"
  ],
  [
   "saroop burari",
   "SAROOP VIHAR (BURARI)"
  ],
  [
   "sarup kadi",
   "SARUP VIHAR, KADIPUR"
  ],
  [
   "sarup nagar",
   "SARUP NAGAR (UNIVERSITY)"
  ],
  [
   "saroop",
   "SAROOP NAGAR EXTN. (SOUTH),DELHI (REG. NO. 697)"
  ],
  [
   "satya",
   "SATYA VIHAR (KAMAL PUR BURARI)"
  ],
  [
   "sewa",
   "SEWA KUTIR"
  ],
  [
   "shah alam",
   "DHIR PUR ENCLAVE NEAR SHAH ALAM BANDH, DELHI- (REG. NO. 1397)"
  ],
  [
   "sharda",
   "SHARDA NAND ENCLAVE BHALSWA"
  ],
  [
   "shastri",
   "SHASTRI PARK, NATHU PURA"
  ],
  [
   "shiv kunj",
   "SHIV KUNJ,AREA NO.5 B-BLOCK, SANT NAGAR BURARI (REG. NO. 486)"
  ],
  [
   "shiv puri",
   "SHIV PURI NEAR SAMAHPUR"
  ],
  [
   "shiv vihar",
   "SHIV VIHAR BURARI BAKHTAWAR PUR ROAD IBRAHIM PUR DELHI (REG. NO. 1429)"
  ],
  [
   "sirar rural",
   "SIRAS PUR VILLAGE (RURAL)"
  ],
  [
   "siras extn",
   "SIRASPUR EXTN)"
  ],
  [
   "siras",
   "SIRASPUR VILLAGE"
  ],
  [
   "sma",
   "SMA CO-OPERATIVE INDUSTRIAL. ESTATE (JAHANGIRPURI)"
  ],
  [
   "ssi",
   "SSI"
  ],
  [
   "suraj nagar",
   "SURAJ NAGAR"
  ],
  [
   "sushant",
   "SUSHANT VIHAR IBRAHIMPUR"
  ],
  [
   "swami shra",
   "SWAMI SHRADDHANAND PARK"
  ],
  [
   "swarg ashram",
   "SWARG ASHRAM COLONY, KINGSWAY CAMP. DELHI-9 (REG. NO. 1414)"
  ],
  [
   "swaroop nagar",
   "J AND K BLOCK, SWAROOP NAGAR, DELHI-42 (REG. NO. 63-LOP)"
  ],
  [
   "tagore park extn",
   "TAGORE PARK EXTN."
  ],
  [
   "tagore",
   "TAGORE PARK"
  ],
  [
   "teacher",
   "TEACHER COLONY"
  ],
  [
   "temple colony",
   "TEMPLE COLONY SHAMAYPUR"
  ],
  [
   "timar pur",
   "TIMAR PUR"
  ],
  [
   "timarpur",
   "TIMAR PUR"
  ],
  [
   "tomar",
   "TOMAR COLONY KAMAL PUR MAJRA"
  ],
  [
   "university",
   "UNIVERSITY AREA (NORTH CAMPUS)"
  ],
  [
   "uttranchal",
   "UTTRANCHAL ENCLAVE (KAMAL PUR)"
  ],
  [
   "vijay nagar",
   "VIJAY NAGAR"
  ],
  [
   "vijay burari",
   "VIJAY COLONY, SALEMPUR MAZARA, BURARI EXTN., DELHI (REG. NO. 507)"
  ],
  [
   "wazirabad",
   "WAZIRABAD"
  ],
  [
   "yadav",
   "YADAV NAGAR SAMAYPUR"
  ],
  [
   "yoraj",
   "YORAJ COLONY"
  ],
  [
   "burari extn",
   "BURARI EXTN. COLONY"
  ],
  [
   "burari",
   "BURARI"
  ],
  [
   "nathu colony",
   "NATHU COLONY"
  ],
  [
   "nathu",
   "NATHU PURA"
  ]
 ]
};
  if (typeof module !== 'undefined' && module.exports) module.exports = DATA; else root.TaxData = DATA;
})(typeof self !== 'undefined' ? self : this);
