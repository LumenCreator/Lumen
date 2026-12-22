/* Names the scan recognises. Matching is case-sensitive and whole-word, because "US" and "us",
 * "Polish" and "polish", "Turkey" and "turkey" are different words in a headline. */

/* Phrases that contain a country's name but are not about that country. Removed first. */
export const NOT_A_COUNTRY = [
  'Latin American?s?', 'South American?s?', 'North American?s?', 'Central American?s?', 'South China Sea', 'East China Sea',
  'South China Morning Post', 'New Mexico', 'New England', 'Indian Ocean', 'American Indians?', 'Native Americans?', 'Bank of America',
  'American Airlines', 'Anglo American', 'Pan American', 'American Express', 'British Columbia', 'British Airways', 'Air France', 'Deutsche Bank',
  'Panama hats?', 'Jersey City', 'Persian Gulf', 'French fries', 'Swiss cheese', 'Paris [Aa]greement', 'Mongolian hotpot', 'London, Ontario', 'Nikkei (?:poll|survey|Asia)'
];

export const COUNTRIES = {
  US: 'United States|U\\.S\\.A?\\.?|US|USA|America|Americans?|Washington|White House|Wall Street|Trump|Federal Reserve|the Fed|Fed|Pentagon|Congress|California|Texas|Florida|New York|Silicon Valley',
  CA: 'Canada|Canadians?|Ottawa|Toronto|Alberta|Quebec|Ontario|Bank of Canada',
  MX: 'Mexico|Mexicans?', BR: 'Brazil|Brazilians?|Brasilia|Brasília|Sao Paulo|São Paulo|Lula|Petrobras', AR: 'Argentin(?:a|e|es|ian|ians|a\'s)|Buenos Aires|Milei',
  CL: 'Chile|Chileans?|Santiago', PE: 'Peru|Peruvians?|Lima', CO: 'Colombia|Colombians?|Bogota|Bogotá', VE: 'Venezuela|Venezuelans?|Caracas|Maduro',
  EC: 'Ecuador|Ecuadore?ans?|Quito', BO: 'Bolivia|Bolivians?|La Paz', UY: 'Uruguay|Uruguayans?|Montevideo', PY: 'Paraguay|Paraguayans?', GY: 'Guyana|Guyanese', SR: 'Suriname',
  CU: 'Cuba|Cubans?|Havana', HT: 'Haiti|Haitians?', DO: 'Dominican Republic', JM: 'Jamaica|Jamaicans?', TT: 'Trinidad(?: and Tobago)?', BS: 'Bahamas',
  PA: 'Panama|Panamanians?|Panama Canal', CR: 'Costa Rica|Costa Ricans?', NI: 'Nicaragua|Nicaraguans?', HN: 'Honduras|Hondurans?', SV: 'El Salvador|Salvadorans?|Bukele', GT: 'Guatemala|Guatemalans?', BZ: 'Belize', PR: 'Puerto Rico',
  GB: 'United Kingdom|U\\.K\\.|UK|Britain|Britons?|British|England|Scotland|Scottish|Wales|London|Bank of England|Downing Street', IE: 'Ireland|Irish|Dublin',
  DE: 'Germany|Germans?|Berlin|Bundesbank|Frankfurt|Munich', FR: 'France|French|Paris|Macron', IT: 'Italy|Italians?|Rome|Milan|Meloni', ES: 'Spain|Spanish|Spaniards?|Madrid|Barcelona', PT: 'Portugal|Portuguese|Lisbon',
  NL: 'Netherlands|Dutch|Amsterdam|The Hague', BE: 'Belgium|Belgians?', LU: 'Luxembourg', CH: 'Switzerland|Swiss|Zurich|Geneva', AT: 'Austria|Austrians?|Vienna',
  SE: 'Sweden|Swedish|Swedes?|Stockholm', NO: 'Norway|Norwegians?|Oslo', DK: 'Denmark|Danish|Danes|Copenhagen', FI: 'Finland|Finnish|Finns|Helsinki', IS: 'Iceland|Icelandic', GL: 'Greenland',
  PL: 'Poland|Polish|Poles|Warsaw', CZ: 'Czech(?: Republic|ia|s)?|Prague', SK: 'Slovakia|Slovaks?|Bratislava', HU: 'Hungary|Hungarians?|Budapest|Orban|Orbán', RO: 'Romania|Romanians?|Bucharest', BG: 'Bulgaria|Bulgarians?|Sofia',
  GR: 'Greece|Greeks?|Athens', HR: 'Croatia|Croatians?|Zagreb', SI: 'Slovenia|Slovenians?', RS: 'Serbia|Serbians?|Serbs?|Belgrade', BA: 'Bosnia|Bosnians?|Sarajevo', ME: 'Montenegro', MK: 'North Macedonia', AL: 'Albania|Albanians?|Tirana', CY: 'Cyprus|Cypriots?', MT: 'Malta|Maltese',
  EE: 'Estonia|Estonians?|Tallinn', LV: 'Latvia|Latvians?|Riga', LT: 'Lithuania|Lithuanians?|Vilnius', UA: 'Ukraine|Ukrainians?|Kyiv|Zelensky+y?|Odesa', BY: 'Belarus|Belarusians?|Minsk|Lukashenko', MD: 'Moldova|Moldovans?',
  RU: 'Russia|Russians?|Moscow|Kremlin|Putin', TR: 'Turkey|Turkish|Türkiye|Turks|Ankara|Istanbul|Erdogan|Erdoğan', GE: 'Tbilisi|Georgians', AM: 'Armenia|Armenians?|Yerevan', AZ: 'Azerbaijan|Azerbaijanis?|Azeris?|Baku',
  EU: 'European Union|Europe|Europeans?|EU|Eurozone|eurozone|euro zone|euro area|European Central Bank|ECB|European Commission|Brussels|Lagarde|von der Leyen',
  SA: 'Saudi Arabia|Saudis?|Riyadh|Aramco', AE: 'United Arab Emirates|UAE|U\\.A\\.E\\.|Emiratis?|Dubai|Abu Dhabi', QA: 'Qatar|Qataris?|Doha', KW: 'Kuwait|Kuwaitis?', BH: 'Bahrain|Bahrainis?', OM: 'Oman|Omanis?|Muscat', YE: 'Yemen|Yemenis?|Houthis?|Sanaa',
  IR: 'Iran|Iranians?|Tehran|Khamenei|IRGC', IQ: 'Iraq|Iraqis?|Baghdad|Kurdistan', IL: 'Israel|Israelis?|Tel Aviv|Jerusalem|Netanyahu', PS: 'Palestin(?:e|ians?)|Gaza|West Bank|Hamas', LB: 'Lebanon|Lebanese|Beirut|Hezbollah', SY: 'Syria|Syrians?|Damascus', JO: 'Jordanians?|Amman',
  EG: 'Egypt|Egyptians?|Cairo|Suez Canal', LY: 'Libya|Libyans?|Tripoli', TN: 'Tunisia|Tunisians?|Tunis', DZ: 'Algeria|Algerians?|Algiers', MA: 'Morocco|Moroccans?|Rabat|Casablanca',
  NG: 'Nigeria|Nigerians?|Abuja|Lagos|Tinubu|Dangote', GH: 'Ghana|Ghanaians?|Accra', CI: 'Ivory Coast|C[oô]te d[’\']Ivoire|Ivorians?', SN: 'Senegal|Senegalese|Dakar', ML: 'Mali|Malians?|Bamako', BF: 'Burkina Faso', NE: 'Niger|Niamey', TD: 'Chadian|N[’\']Djamena', CM: 'Cameroon|Cameroonians?', GN: 'Guinea|Guineans?|Conakry', GW: 'Guinea-Bissau', GQ: 'Equatorial Guinea', GM: 'Gambia|Gambians?', SL: 'Sierra Leone', LR: 'Liberia|Liberians?', TG: 'Togo|Togolese', BJ: 'Benin|Beninese', MR: 'Mauritania|Mauritanians?', CV: 'Cape Verde|Cabo Verde',
  ZA: 'South Africa|South Africans?|Johannesburg|Pretoria|Cape Town|Ramaphosa|Eskom', CD: 'Democratic Republic of (?:the )?Congo|DR Congo|DRC|Congo-Kinshasa|Congo|Congolese|Kinshasa', CG: 'Republic of Congo|Congo-Brazzaville|Brazzaville', CF: 'Central African Republic', GA: 'Gabon|Gabonese', AO: 'Angola|Angolans?|Luanda', ZM: 'Zambia|Zambians?|Lusaka', ZW: 'Zimbabwe|Zimbabweans?|Harare', MZ: 'Mozambique|Mozambicans?|Maputo', MW: 'Malawi|Malawians?', BW: 'Botswana', NA: 'Namibia|Namibians?', LS: 'Lesotho', SZ: 'Eswatini', MG: 'Madagascar|Malagasy', MU: 'Mauritius', SC: 'Seychelles',
  KE: 'Kenya|Kenyans?|Nairobi|Ruto', UG: 'Uganda|Ugandans?|Kampala', TZ: 'Tanzania|Tanzanians?|Dar es Salaam', RW: 'Rwanda|Rwandans?|Kigali', BI: 'Burundi', ET: 'Ethiopia|Ethiopians?|Addis Ababa', ER: 'Eritrea|Eritreans?', DJ: 'Djibouti', SO: 'Somalia|Somalis?|Mogadishu', SD: 'Sudan|Sudanese|Khartoum', SS: 'South Sudan|South Sudanese|Juba',
  IN: 'India|Indians?|New Delhi|Delhi|Mumbai|Bengaluru|Modi|Reserve Bank of India|RBI', PK: 'Pakistan|Pakistanis?|Islamabad|Karachi', BD: 'Bangladesh|Bangladeshis?|Dhaka', LK: 'Sri Lanka|Sri Lankans?|Colombo', NP: 'Nepal|Nepalese|Nepalis?|Kathmandu', BT: 'Bhutan', MV: 'Maldives', AF: 'Afghanistan|Afghans?|Kabul|Taliban',
  CN: 'China|Chinese|Beijing|Shanghai|Shenzhen|Guangzhou|Xi Jinping|PBOC|People[’\']s Bank of China|yuan', HK: 'Hong Kong|Hongkongers?|HKMA|Hang Seng', MO: 'Macau|Macao', TW: 'Taiwan|Taiwanese|Taipei', MN: 'Mongolia|Mongolians?',
  JP: 'Japan|Japanese|Tokyo|Osaka|Bank of Japan|BOJ|Takaichi|Nikkei|yen', KR: 'South Korea|South Koreans?|S\\. ?Korean?|Korean?s?|Seoul|Bank of Korea|BOK|KOSPI', KP: 'North Korea|North Koreans?|N\\. ?Korean?|Pyongyang|Kim Jong[ -][Uu]n',
  VN: 'Vietnam|Vietnamese|Hanoi|Ho Chi Minh City', TH: 'Thailand|Thais?|Bangkok', KH: 'Cambodia|Cambodians?|Phnom Penh', LA: 'Laos|Laotians?|Vientiane', MM: 'Myanmar|Burma|Naypyidaw', MY: 'Malaysia|Malaysians?|Kuala Lumpur|Johor', SG: 'Singapore|Singaporeans?|Temasek', ID: 'Indonesia|Indonesians?|Jakarta|Prabowo|Danantara', PH: 'Philippines|Philippine|Filipinos?|Manila|Marcos', BN: 'Brunei', TL: 'East Timor|Timor-Leste',
  KZ: 'Kazakhstan|Kazakhs?|Astana', UZ: 'Uzbekistan|Uzbeks?|Tashkent', TM: 'Turkmenistan', KG: 'Kyrgyzstan|Kyrgyz', TJ: 'Tajikistan|Tajiks?',
  AU: 'Australia|Australians?|Aussies?|Canberra|Sydney|Melbourne|Brisbane|Perth|Queensland|NSW|Reserve Bank of Australia|RBA|ASX|ACCC|APRA|ASIC|Albanese', NZ: 'New Zealand|New Zealanders?|Kiwis|Auckland|Wellington|RBNZ', PG: 'Papua New Guinea', FJ: 'Fiji|Fijians?', SB: 'Solomon Islands', VU: 'Vanuatu', WS: 'Samoa|Samoans?', TO: 'Tonga|Tongans?', NC: 'New Caledonia'
};

/* Listed companies, matched by name. Ambiguous everyday words are left out or qualified on
 * purpose: tagging the wrong company on a story someone may trade is worse than missing one. */
export const COMPANIES = {
  XOM: 'Exxon(?:Mobil| Mobil)?', CVX: 'Chevron', SHEL: 'Shell(?= (?:plc|says|to|sells|buys|profit|and|CEO|Plc|Oil))|Royal Dutch Shell', TTE: 'TotalEnergies', '2222.SR': '(?:Saudi )?Aramco', PBR: 'Petrobras', COP: 'ConocoPhillips', SLB: 'SLB|Schlumberger', BP: 'BP',
  LMT: 'Lockheed(?: Martin)?', RTX: 'RTX|Raytheon', NOC: 'Northrop(?: Grumman)?', GD: 'General Dynamics', 'BA.L': 'BAE Systems', 'RHM.DE': 'Rheinmetall', 'HO.PA': 'Thales', ESLT: 'Elbit(?: Systems)?', BA: 'Boeing', 'AIR.PA': 'Airbus',
  NVDA: 'Nvidia|NVIDIA', TSM: 'TSMC|Taiwan Semiconductor', ASML: 'ASML', AVGO: 'Broadcom', AMD: 'AMD', '005930.KS': 'Samsung(?: Electronics)?(?! (?:C&T|SDI|SDS|Biologics|Life|Heavy|Fire|Securities|Engineering))', '000660.KS': 'SK [Hh]ynix', INTC: 'Intel(?= (?:Corp|says|to|shares|CEO|and|chip|stock|cuts))', MU: 'Micron',
  MSFT: 'Microsoft', AAPL: 'Apple(?![ -](?:pie|juice|orchard|growers?|farm))', GOOGL: 'Google|Alphabet', AMZN: 'Amazon(?! (?:rainforest|basin|river|River|forest|jungle|deforestation|region))', META: 'Meta(?= (?:to|says|and|AI|Platforms|shares|CEO|is|has|will|faces|sued))|Facebook|Instagram', SAP: 'SAP', '9988.HK': 'Alibaba', INFY: 'Infosys', '0700.HK': 'Tencent', '9984.T': 'SoftBank', ORCL: 'Oracle',
  JPM: 'JPMorgan(?: Chase)?|JP ?Morgan', BAC: 'Bank of America', GS: 'Goldman(?: Sachs)?', 'HSBA.L': 'HSBC', 'BNP.PA': 'BNP(?: Paribas)?', 'UBSG.SW': 'UBS', '8306.T': 'MUFG|Mitsubishi UFJ', 'BRK.B': 'Berkshire Hathaway', 'DBK.DE': 'Deutsche Bank',
  TSLA: 'Tesla', TM: 'Toyota(?! (?:Tsusho|Industries|Boshoku))', '1211.HK': 'BYD', 'VOW3.DE': 'Volkswagen|VW', 'MBG.DE': 'Mercedes(?:-Benz)?', GM: 'General Motors|GM', F: 'Ford(?= (?:Motor|says|to|recalls|shares|CEO|and|cuts|will))', STLA: 'Stellantis', '005380.KS': 'Hyundai(?: Motor)?', '7201.T': 'Nissan', '7267.T': 'Honda',
  '300750.SZ': 'CATL', ALB: 'Albemarle', ENPH: 'Enphase', FSLR: 'First Solar', 'VWS.CO': 'Vestas', NEE: 'NextEra',
  BHP: 'BHP', 'AAL.L': 'Anglo American', RIO: 'Rio Tinto', VALE: 'Vale(?= (?:SA|S\\.A\\.|says|to|dam|and|mine))', FCX: 'Freeport(?:-McMoRan)', 'GLEN.L': 'Glencore', NEM: 'Newmont', AA: 'Alcoa', MP: 'MP Materials', 'FMG.AX': 'Fortescue',
  'MAERSK-B.CO': 'Maersk', ZIM: 'ZIM', UPS: 'UPS', FDX: 'FedEx',
  LLY: 'Eli Lilly', 'NOVO-B.CO': 'Novo Nordisk', JNJ: 'Johnson & Johnson|J&J', UNH: 'UnitedHealth', AZN: 'AstraZeneca', PFE: 'Pfizer', 'ROG.SW': 'Roche', 'CSL.AX': 'CSL',
  ADM: 'Archer[- ]Daniels', NTR: 'Nutrien', DE: 'John Deere|Deere', 'NESN.SW': 'Nestl[eé]',
  DAL: 'Delta Air Lines', UAL: 'United Airlines', 'QAN.AX': 'Qantas', 'RYA.IR': 'Ryanair', BKNG: 'Booking\\.com|Booking Holdings',
  WMT: 'Walmart', COST: 'Costco', HD: 'Home Depot', 'MC.PA': 'LVMH', NKE: 'Nike', MCD: 'McDonald[’\']s', PG: 'Procter & Gamble|P&G',
  COIN: 'Coinbase', BTC: '[Bb]itcoin', ETH: 'Ethereum',
  'CBA.AX': 'Commonwealth Bank|CBA|CommBank', 'WBC.AX': 'Westpac', 'NAB.AX': 'NAB|National Australia Bank', 'ANZ.AX': 'ANZ', 'WOW.AX': 'Woolworths|Woolies', 'COL.AX': 'Coles', 'WES.AX': 'Wesfarmers|Bunnings', 'TLS.AX': 'Telstra', 'AGL.AX': 'AGL', 'ORG.AX': 'Origin Energy', 'WDS.AX': 'Woodside', 'STO.AX': 'Santos', 'ALD.AX': 'Ampol', 'SUN.AX': 'Suncorp', 'IAG.AX': 'Insurance Australia Group|IAG', 'QBE.AX': 'QBE', 'MQG.AX': 'Macquarie(?: Group)?', 'TCL.AX': 'Transurban', 'BSL.AX': 'BlueScope', 'JHX.AX': 'James Hardie', 'MPL.AX': 'Medibank', 'RHC.AX': 'Ramsay Health',
  'GC=F': '[Gg]old(?= (?:price|prices|hits|falls|rises|climbs|slips|surges|futures|rally|demand|reserves))|[Bb]ullion', 'CL=F': '[Cc]rude|[Oo]il [Pp]rices?|WTI|Brent', 'NG=F': '[Nn]atural [Gg]as|LNG', 'HG=F': '[Cc]opper', 'ZW=F': '[Ww]heat', LI: '[Ll]ithium', URA: '[Uu]ranium'
};
