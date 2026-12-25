export const INDIAN_LOCATIONS = {
  "Andhra Pradesh": ["Visakhapatnam", "Vijayawada", "Guntur", "Nellore", "Kurnool", "Rajahmundry", "Tirupati", "Kakinada", "Kadapa", "Anantapur"],
  "Arunachal Pradesh": ["Itanagar", "Naharlagun", "Pasighat", "Tawang", "Ziro", "Bomdila"],
  "Assam": ["Guwahati", "Silchar", "Dibrugarh", "Jorhat", "Nagaon", "Tinsukia", "Tezpur", "Bongaigaon", "Dhubri"],
  "Bihar": ["Patna", "Gaya", "Bhagalpur", "Muzaffarpur", "Purnia", "Darbhanga", "Bihar Sharif", "Ara", "Begusarai", "Katihar", "Sasaram", "Samastipur"],
  "Chhattisgarh": ["Raipur", "Bhilai", "Bilaspur", "Korba", "Durg", "Rajnandgaon", "Raigarh", "Jagdalpur", "Ambikapur"],
  "Goa": ["Panaji", "Margao", "Vasco da Gama", "Mapusa", "Ponda"],
  "Gujarat": ["Ahmedabad", "Surat", "Vadodara", "Rajkot", "Bhavnagar", "Jamnagar", "Junagadh", "Gandhinagar", "Anand", "Bharuch", "Morbi", "Bhuj"],
  "Haryana": ["Faridabad", "Gurugram", "Panipat", "Ambala", "Yamunanagar", "Rohtak", "Hisar", "Karnal", "Sonipat", "Sirsa", "Rewari"],
  "Himachal Pradesh": ["Shimla", "Dharamshala", "Solan", "Mandi", "Baddi", "Nahan", "Kullu", "Hamirpur"],
  "Jharkhand": ["Ranchi", "Jamshedpur", "Dhanbad", "Bokaro Steel City", "Deoghar", "Phusro", "Hazaribagh", "Giridih", "Ramgarh"],
  "Karnataka": ["Bengaluru", "Mysuru", "Hubballi-Dharwad", "Mangaluru", "Belagavi", "Kalaburagi", "Davanagere", "Ballari", "Shivamogga", "Tumakuru"],
  "Kerala": ["Thiruvananthapuram", "Kochi", "Kozhikode", "Kollam", "Thrissur", "Alappuzha", "Palakkad", "Kannur", "Kottayam"],
  "Madhya Pradesh": ["Indore", "Bhopal", "Jabalpur", "Gwalior", "Ujjain", "Sagar", "Dewas", "Satna", "Ratlam", "Rewa", "Chhindwara"],
  "Maharashtra": ["Mumbai", "Pune", "Nagpur", "Thane", "Nashik", "Kalyan-Dombivli", "Vasai-Virar", "Aurangabad", "Navi Mumbai", "Kolhapur", "Solapur", "Jalgaon", "Amravati", "Akola"],
  "Manipur": ["Imphal", "Thoubal", "Kakching", "Ukhrul", "Churachandpur"],
  "Meghalaya": ["Shillong", "Tura", "Jowai", "Nongstoin", "Williamnagar"],
  "Mizoram": ["Aizawl", "Lunglei", "Saiha", "Champhai"],
  "Nagaland": ["Dimapur", "Kohima", "Mokokchung", "Wokha", "Tuensang"],
  "Odisha": ["Bhubaneswar", "Cuttack", "Rourkela", "Berhampur", "Sambalpur", "Puri", "Balasore", "Bhadrak", "Baripada", "Angul", "Jharsuguda"],
  "Punjab": ["Ludhiana", "Amritsar", "Jalandhar", "Patiala", "Bathinda", "Mohali", "Hoshiarpur", "Pathankot", "Moga", "Firozpur"],
  "Rajasthan": ["Jaipur", "Jodhpur", "Kota", "Bikaner", "Ajmer", "Udaipur", "Bhilwara", "Alwar", "Sikar", "Chittorgarh", "Sri Ganganagar"],
  "Sikkim": ["Gangtok", "Namchi", "Geyzing", "Mangan"],
  "Tamil Nadu": ["Chennai", "Coimbatore", "Madurai", "Tiruchirappalli", "Salem", "Tirunelveli", "Erode", "Vellore", "Thoothukudi", "Thanjavur"],
  "Telangana": ["Hyderabad", "Warangal", "Nizamabad", "Karimnagar", "Ramagundam", "Khammam", "Nalgonda", "Mahbubnagar"],
  "Tripura": ["Agartala", "Dharmanagar", "Kailasahar", "Udaipur", "Belonia"],
  "Uttar Pradesh": ["Lucknow", "Kanpur", "Ghaziabad", "Agra", "Meerut", "Varanasi", "Prayagraj", "Bareilly", "Aligarh", "Moradabad", "Noida", "Ayodhya", "Mathura", "Jhansi", "Gorakhpur"],
  "Uttarakhand": ["Dehradun", "Haridwar", "Roorkee", "Haldwani", "Rudrapur", "Rishikesh", "Kashipur", "Nainital"],
  "West Bengal": ["Kolkata", "Asansol", "Siliguri", "Durgapur", "Bardhaman", "Malda", "Baharampur", "Habra", "Kharagpur", "Howrah"],

  "Jammu & Kashmir": ["Srinagar", "Jammu", "Anantnag", "Baramulla", "Pulwama", "Kathua", "Udhampur"],
  "Ladakh": ["Leh", "Kargil"],

  "Andaman & Nicobar Islands": ["Port Blair", "Diglipur", "Mayabunder"],
  "Chandigarh": ["Chandigarh"],
  "Dadra & Nagar Haveli and Daman & Diu": ["Daman", "Diu", "Silvassa"],
  "Delhi": ["New Delhi", "North Delhi", "South Delhi", "East Delhi", "West Delhi"],
  "Lakshadweep": ["Kavaratti", "Agatti", "Amini"],
  "Puducherry": ["Puducherry", "Karaikal", "Mahe", "Yanam"]
};

export const STATES = Object.keys(INDIAN_LOCATIONS).sort();

export const INTERNATIONAL_LOCATIONS = {
  "Australia": {
    "New South Wales": ["Sydney", "Newcastle", "Wollongong"],
    "Victoria": ["Melbourne", "Geelong", "Ballarat"],
    "Queensland": ["Brisbane", "Gold Coast", "Sunshine Coast"],
    "Western Australia": ["Perth", "Fremantle"],
    "South Australia": ["Adelaide"],
  },
  "Bahrain": {
    "Capital Governorate": ["Manama"],
    "Muharraq Governorate": ["Muharraq"],
    "Northern Governorate": ["Budaiya"],
  },
  "Bangladesh": {
    "Dhaka": ["Dhaka", "Gazipur", "Narayanganj"],
    "Chattogram": ["Chattogram", "Cox's Bazar"],
    "Sylhet": ["Sylhet"],
    "Rajshahi": ["Rajshahi"],
  },
  "Bhutan": {
    "Thimphu": ["Thimphu"],
    "Paro": ["Paro"],
    "Chukha": ["Phuentsholing"],
  },
  "Canada": {
    "Ontario": ["Toronto", "Ottawa", "Mississauga", "Brampton", "Waterloo"],
    "British Columbia": ["Vancouver", "Victoria", "Surrey"],
    "Alberta": ["Calgary", "Edmonton"],
    "Quebec": ["Montreal", "Quebec City"],
  },
  "France": {
    "Île-de-France": ["Paris", "Versailles"],
    "Auvergne-Rhône-Alpes": ["Lyon", "Grenoble"],
    "Provence-Alpes-Côte d'Azur": ["Marseille", "Nice"],
  },
  "Germany": {
    "Bavaria": ["Munich", "Nuremberg"],
    "Berlin": ["Berlin"],
    "Hesse": ["Frankfurt", "Wiesbaden"],
    "North Rhine-Westphalia": ["Cologne", "Düsseldorf", "Bonn"],
    "Baden-Württemberg": ["Stuttgart", "Heidelberg"],
  },
  "Indonesia": {
    "Jakarta": ["Jakarta"],
    "West Java": ["Bandung", "Bekasi"],
    "Bali": ["Denpasar"],
  },
  "Ireland": {
    "Leinster": ["Dublin"],
    "Munster": ["Cork", "Limerick"],
    "Connacht": ["Galway"],
  },
  "Japan": {
    "Tokyo": ["Tokyo"],
    "Osaka": ["Osaka"],
    "Kyoto": ["Kyoto"],
    "Kanagawa": ["Yokohama"],
  },
  "Kenya": {
    "Nairobi": ["Nairobi"],
    "Mombasa": ["Mombasa"],
    "Kisumu": ["Kisumu"],
  },
  "Kuwait": {
    "Al Asimah": ["Kuwait City"],
    "Hawalli": ["Hawalli", "Salmiya"],
    "Ahmadi": ["Fahaheel"],
  },
  "Malaysia": {
    "Kuala Lumpur": ["Kuala Lumpur"],
    "Selangor": ["Petaling Jaya", "Shah Alam", "Subang Jaya"],
    "Penang": ["George Town"],
    "Johor": ["Johor Bahru"],
  },
  "Nepal": {
    "Bagmati": ["Kathmandu", "Lalitpur", "Bhaktapur"],
    "Gandaki": ["Pokhara"],
    "Koshi": ["Biratnagar", "Dharan"],
  },
  "Netherlands": {
    "North Holland": ["Amsterdam", "Haarlem"],
    "South Holland": ["Rotterdam", "The Hague", "Leiden"],
    "Utrecht": ["Utrecht"],
  },
  "New Zealand": {
    "Auckland": ["Auckland"],
    "Wellington": ["Wellington"],
    "Canterbury": ["Christchurch"],
  },
  "Nigeria": {
    "Lagos": ["Lagos", "Ikeja"],
    "FCT Abuja": ["Abuja"],
    "Rivers": ["Port Harcourt"],
  },
  "Oman": {
    "Muscat": ["Muscat", "Seeb"],
    "Dhofar": ["Salalah"],
    "Al Batinah North": ["Sohar"],
  },
  "Philippines": {
    "Metro Manila": ["Manila", "Makati", "Quezon City"],
    "Cebu": ["Cebu City"],
  },
  "Qatar": {
    "Doha": ["Doha"],
    "Al Wakrah": ["Al Wakrah"],
    "Al Khor": ["Al Khor"],
  },
  "Saudi Arabia": {
    "Riyadh": ["Riyadh"],
    "Makkah": ["Jeddah", "Mecca"],
    "Eastern Province": ["Dammam", "Khobar", "Jubail"],
  },
  "Singapore": {
    "Central Region": ["Singapore"],
    "East Region": ["Tampines", "Bedok"],
    "West Region": ["Jurong East", "Clementi"],
  },
  "South Africa": {
    "Gauteng": ["Johannesburg", "Pretoria"],
    "Western Cape": ["Cape Town"],
    "KwaZulu-Natal": ["Durban"],
  },
  "South Korea": {
    "Seoul": ["Seoul"],
    "Busan": ["Busan"],
    "Incheon": ["Incheon"],
  },
  "Sri Lanka": {
    "Western Province": ["Colombo", "Negombo"],
    "Central Province": ["Kandy"],
    "Southern Province": ["Galle"],
  },
  "Switzerland": {
    "Zurich": ["Zurich"],
    "Geneva": ["Geneva"],
    "Basel-Stadt": ["Basel"],
  },
  "Thailand": {
    "Bangkok": ["Bangkok"],
    "Chiang Mai": ["Chiang Mai"],
    "Phuket": ["Phuket"],
  },
  "United Arab Emirates": {
    "Dubai": ["Dubai"],
    "Abu Dhabi": ["Abu Dhabi", "Al Ain"],
    "Sharjah": ["Sharjah"],
    "Ajman": ["Ajman"],
    "Ras Al Khaimah": ["Ras Al Khaimah"],
  },
  "United Kingdom": {
    "England": ["London", "Manchester", "Birmingham", "Leeds", "Oxford", "Cambridge", "Bristol"],
    "Scotland": ["Edinburgh", "Glasgow", "Aberdeen"],
    "Wales": ["Cardiff", "Swansea"],
    "Northern Ireland": ["Belfast"],
  },
  "United States": {
    "California": ["Los Angeles", "San Francisco", "San Jose", "San Diego", "Sacramento"],
    "New York": ["New York City", "Buffalo", "Rochester", "Albany"],
    "Texas": ["Houston", "Dallas", "Austin", "San Antonio"],
    "Massachusetts": ["Boston", "Cambridge"],
    "Illinois": ["Chicago", "Naperville"],
    "Washington": ["Seattle", "Bellevue", "Redmond"],
    "New Jersey": ["Newark", "Jersey City", "Edison"],
    "Florida": ["Miami", "Orlando", "Tampa"],
  },
  "Vietnam": {
    "Hanoi": ["Hanoi"],
    "Ho Chi Minh": ["Ho Chi Minh City"],
    "Da Nang": ["Da Nang"],
  },
};

export const COUNTRY_OPTIONS = [
  "India",
  ...Object.keys(INTERNATIONAL_LOCATIONS).sort(),
  "Other",
];

export function getStatesForCountry(country) {
  if (!country) return [];
  if (country === "India") return STATES;
  const countryMap = INTERNATIONAL_LOCATIONS[country];
  return countryMap ? Object.keys(countryMap).sort() : [];
}

export function getCitiesForState(country, state) {
  if (!country || !state) return [];
  if (country === "India") return INDIAN_LOCATIONS[state] || [];
  const countryMap = INTERNATIONAL_LOCATIONS[country];
  return countryMap?.[state] || [];
}

export const TEACHER_LANGUAGE_OPTIONS = [
  "English",
  "Hindi",
  "Bengali",
  "Assamese",
  "Odia",
  "Tamil",
  "Telugu",
  "Kannada",
  "Malayalam",
  "Marathi",
  "Gujarati",
  "Punjabi",
  "Urdu",
  "Sanskrit",
  "Other",
];

export function normalizeLanguagesInput(selectedLanguages, otherLanguagesText = "") {
  const list = Array.isArray(selectedLanguages)
    ? selectedLanguages
    : typeof selectedLanguages === "string"
      ? selectedLanguages.split(",")
      : [];

  const result = [];
  const seen = new Set();

  const pushUnique = (raw) => {
    if (typeof raw !== "string") return;
    const cleaned = raw.trim().slice(0, 60);
    if (!cleaned || cleaned.toLowerCase() === "other") return;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(cleaned);
    }
  };

  for (const item of list) {
    if (typeof item === "string") {
      for (const part of item.split(",")) {
        pushUnique(part);
      }
    }
  }

  if (typeof otherLanguagesText === "string" && otherLanguagesText.trim()) {
    for (const part of otherLanguagesText.split(",")) {
      pushUnique(part);
    }
  }

  return result;
}
