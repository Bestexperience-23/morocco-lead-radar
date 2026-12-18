export interface MoroccanCity {
  readonly slug: string;
  readonly nameAr: string;
  readonly nameFr: string;
  readonly region: string;
  readonly lat: number;
  readonly lon: number;
  readonly radiusMeters: number;
  readonly marketTier: 1 | 2 | 3;
  readonly aliases: readonly string[];
}

export interface MoroccanNeighborhood {
  readonly slug: string;
  readonly citySlug: string;
  readonly nameAr: string;
  readonly nameFr: string;
  readonly lat: number;
  readonly lon: number;
  readonly radiusMeters: number;
  readonly highPurchasingPower: boolean;
  readonly aliases: readonly string[];
}

export interface OverpassTagFilter {
  readonly key: string;
  readonly values: readonly string[];
}

export interface BusinessCategory {
  readonly slug: string;
  readonly nameAr: string;
  readonly nameFr: string;
  readonly directoryQueryFr: string;
  readonly goAfricaSlug: string | null;
  readonly purchasingPowerWeight: 1 | 2 | 3;
  readonly searchKeywords: readonly string[];
  readonly overpassFilters: readonly OverpassTagFilter[];
}

export const MOROCCAN_CITIES: readonly MoroccanCity[] = [
  {
    slug: "casablanca",
    nameAr: "الدار البيضاء",
    nameFr: "Casablanca",
    region: "Casablanca-Settat",
    lat: 33.5731,
    lon: -7.5898,
    radiusMeters: 16000,
    marketTier: 1,
    aliases: ["casa", "dar el beida", "الدار البيضاء", "كازا"]
  },
  {
    slug: "rabat",
    nameAr: "الرباط",
    nameFr: "Rabat",
    region: "Rabat-Salé-Kénitra",
    lat: 34.0209,
    lon: -6.8416,
    radiusMeters: 12000,
    marketTier: 1,
    aliases: ["rabat", "الرباط"]
  },
  {
    slug: "marrakech",
    nameAr: "مراكش",
    nameFr: "Marrakech",
    region: "Marrakech-Safi",
    lat: 31.6295,
    lon: -7.9811,
    radiusMeters: 14000,
    marketTier: 1,
    aliases: ["marrakech", "marrakesh", "مراكش"]
  },
  {
    slug: "tanger",
    nameAr: "طنجة",
    nameFr: "Tanger",
    region: "Tanger-Tétouan-Al Hoceïma",
    lat: 35.7595,
    lon: -5.834,
    radiusMeters: 13000,
    marketTier: 1,
    aliases: ["tanger", "tangier", "طنجة"]
  },
  {
    slug: "agadir",
    nameAr: "أكادير",
    nameFr: "Agadir",
    region: "Souss-Massa",
    lat: 30.4278,
    lon: -9.5981,
    radiusMeters: 12000,
    marketTier: 1,
    aliases: ["agadir", "أكادير", "اكادير"]
  },
  {
    slug: "fes",
    nameAr: "فاس",
    nameFr: "Fès",
    region: "Fès-Meknès",
    lat: 34.0181,
    lon: -5.0078,
    radiusMeters: 12000,
    marketTier: 1,
    aliases: ["fes", "fez", "fès", "فاس"]
  },
  {
    slug: "sale",
    nameAr: "سلا",
    nameFr: "Salé",
    region: "Rabat-Salé-Kénitra",
    lat: 34.0531,
    lon: -6.7985,
    radiusMeters: 10000,
    marketTier: 2,
    aliases: ["sale", "salé", "سلا"]
  },
  {
    slug: "meknes",
    nameAr: "مكناس",
    nameFr: "Meknès",
    region: "Fès-Meknès",
    lat: 33.8935,
    lon: -5.5473,
    radiusMeters: 11000,
    marketTier: 2,
    aliases: ["meknes", "meknès", "مكناس"]
  },
  {
    slug: "oujda",
    nameAr: "وجدة",
    nameFr: "Oujda",
    region: "Oriental",
    lat: 34.6814,
    lon: -1.9086,
    radiusMeters: 11000,
    marketTier: 2,
    aliases: ["oujda", "وجدة"]
  },
  {
    slug: "kenitra",
    nameAr: "القنيطرة",
    nameFr: "Kénitra",
    region: "Rabat-Salé-Kénitra",
    lat: 34.261,
    lon: -6.5802,
    radiusMeters: 10000,
    marketTier: 2,
    aliases: ["kenitra", "kénitra", "القنيطرة"]
  },
  {
    slug: "tetouan",
    nameAr: "تطوان",
    nameFr: "Tétouan",
    region: "Tanger-Tétouan-Al Hoceïma",
    lat: 35.5889,
    lon: -5.3626,
    radiusMeters: 10000,
    marketTier: 2,
    aliases: ["tetouan", "tétouan", "تطوان"]
  },
  {
    slug: "mohammedia",
    nameAr: "المحمدية",
    nameFr: "Mohammedia",
    region: "Casablanca-Settat",
    lat: 33.6866,
    lon: -7.383,
    radiusMeters: 9000,
    marketTier: 2,
    aliases: ["mohammedia", "المحمدية"]
  },
  {
    slug: "el-jadida",
    nameAr: "الجديدة",
    nameFr: "El Jadida",
    region: "Casablanca-Settat",
    lat: 33.2316,
    lon: -8.5007,
    radiusMeters: 9000,
    marketTier: 2,
    aliases: ["el jadida", "el-jadida", "الجديدة"]
  },
  {
    slug: "safi",
    nameAr: "آسفي",
    nameFr: "Safi",
    region: "Marrakech-Safi",
    lat: 32.2994,
    lon: -9.2372,
    radiusMeters: 9000,
    marketTier: 2,
    aliases: ["safi", "آسفي", "اسفي"]
  },
  {
    slug: "beni-mellal",
    nameAr: "بني ملال",
    nameFr: "Béni Mellal",
    region: "Béni Mellal-Khénifra",
    lat: 32.3373,
    lon: -6.3498,
    radiusMeters: 9000,
    marketTier: 2,
    aliases: ["beni mellal", "béni mellal", "بني ملال"]
  },
  {
    slug: "nador",
    nameAr: "الناظور",
    nameFr: "Nador",
    region: "Oriental",
    lat: 35.1681,
    lon: -2.9335,
    radiusMeters: 9000,
    marketTier: 2,
    aliases: ["nador", "الناظور"]
  },
  {
    slug: "essaouira",
    nameAr: "الصويرة",
    nameFr: "Essaouira",
    region: "Marrakech-Safi",
    lat: 31.5085,
    lon: -9.7595,
    radiusMeters: 8000,
    marketTier: 2,
    aliases: ["essaouira", "الصويرة"]
  },
  {
    slug: "ouarzazate",
    nameAr: "ورزازات",
    nameFr: "Ouarzazate",
    region: "Drâa-Tafilalet",
    lat: 30.9335,
    lon: -6.937,
    radiusMeters: 8000,
    marketTier: 3,
    aliases: ["ouarzazate", "ورزازات"]
  },
  {
    slug: "khouribga",
    nameAr: "خريبكة",
    nameFr: "Khouribga",
    region: "Béni Mellal-Khénifra",
    lat: 32.8811,
    lon: -6.9063,
    radiusMeters: 8000,
    marketTier: 3,
    aliases: ["khouribga", "خريبكة"]
  },
  {
    slug: "settat",
    nameAr: "سطات",
    nameFr: "Settat",
    region: "Casablanca-Settat",
    lat: 33.001,
    lon: -7.6166,
    radiusMeters: 8000,
    marketTier: 3,
    aliases: ["settat", "سطات"]
  },
  {
    slug: "taza",
    nameAr: "تازة",
    nameFr: "Taza",
    region: "Fès-Meknès",
    lat: 34.2133,
    lon: -4.0103,
    radiusMeters: 8000,
    marketTier: 3,
    aliases: ["taza", "تازة"]
  },
  {
    slug: "laayoune",
    nameAr: "العيون",
    nameFr: "Laâyoune",
    region: "Laâyoune-Sakia El Hamra",
    lat: 27.1253,
    lon: -13.1625,
    radiusMeters: 9000,
    marketTier: 2,
    aliases: ["laayoune", "laâyoune", "العيون"]
  },
  {
    slug: "dakhla",
    nameAr: "الداخلة",
    nameFr: "Dakhla",
    region: "Dakhla-Oued Ed-Dahab",
    lat: 23.6848,
    lon: -15.957,
    radiusMeters: 9000,
    marketTier: 2,
    aliases: ["dakhla", "الداخلة"]
  },
  {
    slug: "al-hoceima",
    nameAr: "الحسيمة",
    nameFr: "Al Hoceïma",
    region: "Tanger-Tétouan-Al Hoceïma",
    lat: 35.2517,
    lon: -3.9372,
    radiusMeters: 8000,
    marketTier: 3,
    aliases: ["al hoceima", "al hoceïma", "الحسيمة"]
  },
  {
    slug: "larache",
    nameAr: "العرائش",
    nameFr: "Larache",
    region: "Tanger-Tétouan-Al Hoceïma",
    lat: 35.1932,
    lon: -6.1557,
    radiusMeters: 8000,
    marketTier: 3,
    aliases: ["larache", "العرائش"]
  },
  {
    slug: "berkane",
    nameAr: "بركان",
    nameFr: "Berkane",
    region: "Oriental",
    lat: 34.92,
    lon: -2.32,
    radiusMeters: 8000,
    marketTier: 3,
    aliases: ["berkane", "بركان"]
  },
  {
    slug: "temara",
    nameAr: "تمارة",
    nameFr: "Témara",
    region: "Rabat-Salé-Kénitra",
    lat: 33.9287,
    lon: -6.9066,
    radiusMeters: 9000,
    marketTier: 2,
    aliases: ["temara", "témara", "تمارة"]
  },
  {
    slug: "ifrane",
    nameAr: "إفران",
    nameFr: "Ifrane",
    region: "Fès-Meknès",
    lat: 33.5228,
    lon: -5.111,
    radiusMeters: 7000,
    marketTier: 2,
    aliases: ["ifrane", "إفران", "افران"]
  },
  {
    slug: "chefchaouen",
    nameAr: "شفشاون",
    nameFr: "Chefchaouen",
    region: "Tanger-Tétouan-Al Hoceïma",
    lat: 35.1688,
    lon: -5.2636,
    radiusMeters: 7000,
    marketTier: 2,
    aliases: ["chefchaouen", "chaouen", "شفشاون"]
  },
  {
    slug: "guelmim",
    nameAr: "كلميم",
    nameFr: "Guelmim",
    region: "Guelmim-Oued Noun",
    lat: 28.987,
    lon: -10.0574,
    radiusMeters: 8000,
    marketTier: 3,
    aliases: ["guelmim", "كلميم"]
  },
  {
    slug: "errachidia",
    nameAr: "الرشيدية",
    nameFr: "Errachidia",
    region: "Drâa-Tafilalet",
    lat: 31.9314,
    lon: -4.4266,
    radiusMeters: 8000,
    marketTier: 3,
    aliases: ["errachidia", "الرشيدية"]
  }
] as const;

export const BUSINESS_CATEGORIES: readonly BusinessCategory[] = [
  {
    slug: "restaurants",
    nameAr: "المطاعم",
    nameFr: "Restaurants",
    directoryQueryFr: "restaurant",
    goAfricaSlug: "restaurants",
    purchasingPowerWeight: 2,
    searchKeywords: ["restaurant", "مطعم", "restauration", "bistro", "grill"],
    overpassFilters: [{ key: "amenity", values: ["restaurant"] }]
  },
  {
    slug: "snacks",
    nameAr: "السناكات والفاست فود",
    nameFr: "Snacks & Fast-food",
    directoryQueryFr: "snack",
    goAfricaSlug: "restaurants",
    purchasingPowerWeight: 1,
    searchKeywords: ["snack", "fast food", "tacos", "burger", "pizzeria", "سناك"],
    overpassFilters: [{ key: "amenity", values: ["fast_food", "food_court"] }]
  },
  {
    slug: "cafes",
    nameAr: "المقاهي والشاي",
    nameFr: "Cafés & Salons de thé",
    directoryQueryFr: "cafe",
    goAfricaSlug: "restaurants",
    purchasingPowerWeight: 2,
    searchKeywords: ["cafe", "café", "coffee", "salon de the", "مقهى"],
    overpassFilters: [{ key: "amenity", values: ["cafe", "ice_cream"] }]
  },
  {
    slug: "hotels",
    nameAr: "الفنادق والرياضات",
    nameFr: "Hôtels & Riads",
    directoryQueryFr: "hotel",
    goAfricaSlug: "hotels",
    purchasingPowerWeight: 3,
    searchKeywords: ["hotel", "hôtel", "riad", "auberge", "resort", "فندق", "رياض"],
    overpassFilters: [
      { key: "tourism", values: ["hotel", "guest_house", "hostel", "motel", "resort", "apartment"] }
    ]
  },
  {
    slug: "gaming",
    nameAr: "قاعات الألعاب والترفيه",
    nameFr: "Salles de jeux & Gaming",
    directoryQueryFr: "salle de jeux",
    goAfricaSlug: "cybercafes",
    purchasingPowerWeight: 2,
    searchKeywords: ["gaming", "salle de jeux", "playstation", "esport", "cyber", "قاعة ألعاب"],
    overpassFilters: [
      { key: "leisure", values: ["amusement_arcade", "bowling_alley", "escape_game"] },
      { key: "amenity", values: ["internet_cafe"] }
    ]
  },
  {
    slug: "salons",
    nameAr: "صالونات الحلاقة والتجميل",
    nameFr: "Salons de coiffure & Beauté",
    directoryQueryFr: "salon coiffure",
    goAfricaSlug: "commerces",
    purchasingPowerWeight: 2,
    searchKeywords: ["salon", "coiffure", "beaute", "esthetic", "spa", "hammam", "صالون"],
    overpassFilters: [
      { key: "shop", values: ["hairdresser", "beauty", "cosmetics"] },
      { key: "leisure", values: ["sauna"] }
    ]
  },
  {
    slug: "clinics",
    nameAr: "العيادات والأطباء",
    nameFr: "Cliniques, Dentistes & Cabinets",
    directoryQueryFr: "dentiste",
    goAfricaSlug: "dentistes",
    purchasingPowerWeight: 3,
    searchKeywords: ["clinique", "dentiste", "dentist", "cabinet", "medecin", "centre medical", "عيادة", "طبيب"],
    overpassFilters: [{ key: "amenity", values: ["clinic", "dentist", "doctors", "pharmacy"] }]
  },
  {
    slug: "real-estate",
    nameAr: "الوكالات العقارية",
    nameFr: "Agences immobilières",
    directoryQueryFr: "agence immobiliere",
    goAfricaSlug: "agences-immobilieres",
    purchasingPowerWeight: 3,
    searchKeywords: ["immobilier", "agence immobiliere", "promoteur", "عقار"],
    overpassFilters: [{ key: "office", values: ["estate_agent", "property_management"] }]
  },
  {
    slug: "car-rental",
    nameAr: "كراء السيارات والسياحة",
    nameFr: "Location de voitures & Agences",
    directoryQueryFr: "location voiture",
    goAfricaSlug: "agences-de-voyage",
    purchasingPowerWeight: 3,
    searchKeywords: ["location voiture", "rent a car", "agence de voyage", "كراء السيارات"],
    overpassFilters: [
      { key: "amenity", values: ["car_rental"] },
      { key: "shop", values: ["travel_agency"] }
    ]
  },
  {
    slug: "fitness",
    nameAr: "قاعات الرياضة واللياقة",
    nameFr: "Salles de sport & Fitness",
    directoryQueryFr: "salle de sport",
    goAfricaSlug: "tourisme-et-loisirs",
    purchasingPowerWeight: 2,
    searchKeywords: ["gym", "fitness", "salle de sport", "crossfit", "قاعة الرياضة"],
    overpassFilters: [{ key: "leisure", values: ["fitness_centre", "sports_centre"] }]
  },
  {
    slug: "retail",
    nameAr: "المتاجر والمخبزات",
    nameFr: "Boutiques, Pâtisseries & Commerce",
    directoryQueryFr: "patisserie",
    goAfricaSlug: "commerces",
    purchasingPowerWeight: 2,
    searchKeywords: ["boutique", "patisserie", "boulangerie", "magasin", "مخبزة", "متجر"],
    overpassFilters: [{ key: "shop", values: ["bakery", "pastry", "clothes", "electronics", "jewelry"] }]
  },
  {
    slug: "veterinary",
    nameAr: "البياطرة وعيادات الحيوانات",
    nameFr: "Vétérinaires & Cliniques animales",
    directoryQueryFr: "veterinaire",
    goAfricaSlug: "veterinaires",
    purchasingPowerWeight: 3,
    searchKeywords: ["veterinaire", "vétérinaire", "vet", "animal", "بيطري", "طبيب بيطري"],
    overpassFilters: [
      { key: "amenity", values: ["veterinary"] },
      { key: "shop", values: ["pet", "pet_grooming"] }
    ]
  },
  {
    slug: "nutrition",
    nameAr: "التغذية والمكملات والبارافارماسي",
    nameFr: "Nutrition, Compléments & Parapharmacie",
    directoryQueryFr: "parapharmacie",
    goAfricaSlug: "hygiene-corporelle-sante",
    purchasingPowerWeight: 3,
    searchKeywords: [
      "nutrition",
      "parapharmacie",
      "complements",
      "proteine",
      "dietetique",
      "نوتريسيون",
      "مكملات",
      "تغذية"
    ],
    overpassFilters: [
      { key: "shop", values: ["nutrition_supplements", "herbalist", "chemist", "health_food"] }
    ]
  },
  {
    slug: "aesthetics",
    nameAr: "مراكز التجميل والليزر",
    nameFr: "Centres Esthétiques, Spa & Laser",
    directoryQueryFr: "centre esthetique",
    goAfricaSlug: "salon-beaute-esthetique",
    purchasingPowerWeight: 3,
    searchKeywords: ["esthetique", "laser", "spa", "soins", "مركز تجميل", "ليزر"],
    overpassFilters: [
      { key: "shop", values: ["beauty", "massage"] },
      { key: "leisure", values: ["sauna", "spa"] }
    ]
  },
  {
    slug: "education",
    nameAr: "المدارس ومراكز التكوين",
    nameFr: "Écoles privées & Centres de formation",
    directoryQueryFr: "ecole privee",
    goAfricaSlug: "formations-education",
    purchasingPowerWeight: 3,
    searchKeywords: ["ecole", "formation", "langues", "institut", "مدرسة", "تكوين"],
    overpassFilters: [
      { key: "amenity", values: ["school", "college", "language_school", "training"] }
    ]
  }
] as const;

export const MOROCCAN_NEIGHBORHOODS: readonly MoroccanNeighborhood[] = [
  // Casablanca
  { slug: "maarif", citySlug: "casablanca", nameAr: "المعاريف", nameFr: "Maârif", lat: 33.5812, lon: -7.6347, radiusMeters: 2200, highPurchasingPower: true, aliases: ["maarif", "maârif", "المعاريف"] },
  { slug: "anfa-racine", citySlug: "casablanca", nameAr: "أنفا / راسين", nameFr: "Anfa / Racine", lat: 33.5912, lon: -7.6485, radiusMeters: 2500, highPurchasingPower: true, aliases: ["anfa", "racine", "انفا", "أنفا", "راسين"] },
  { slug: "gauthier", citySlug: "casablanca", nameAr: "غوتييه", nameFr: "Gauthier", lat: 33.5892, lon: -7.6289, radiusMeters: 1800, highPurchasingPower: true, aliases: ["gauthier", "غوتييه"] },
  { slug: "bourgogne", citySlug: "casablanca", nameAr: "بوركون", nameFr: "Bourgogne", lat: 33.5985, lon: -7.6392, radiusMeters: 2000, highPurchasingPower: true, aliases: ["bourgogne", "بوركون"] },
  { slug: "ain-diab", citySlug: "casablanca", nameAr: "عين الدياب", nameFr: "Aïn Diab", lat: 33.5944, lon: -7.6749, radiusMeters: 2800, highPurchasingPower: true, aliases: ["ain diab", "aïn diab", "عين الدياب"] },
  { slug: "sidi-maarouf", citySlug: "casablanca", nameAr: "سيدي معروف", nameFr: "Sidi Maârouf", lat: 33.5335, lon: -7.6489, radiusMeters: 3000, highPurchasingPower: true, aliases: ["sidi maarouf", "sidi maârouf", "سيدي معروف"] },
  { slug: "californie", citySlug: "casablanca", nameAr: "كاليفورنيا", nameFr: "Californie", lat: 33.5419, lon: -7.6194, radiusMeters: 2500, highPurchasingPower: true, aliases: ["californie", "كاليفورنيا"] },
  { slug: "centre-ville-casa", citySlug: "casablanca", nameAr: "وسط المدينة", nameFr: "Centre-Ville", lat: 33.5928, lon: -7.6164, radiusMeters: 2200, highPurchasingPower: false, aliases: ["centre ville", "centre-ville", "وسط المدينة"] },
  { slug: "oulfa", citySlug: "casablanca", nameAr: "الألفة", nameFr: "Oulfa", lat: 33.5533, lon: -7.6754, radiusMeters: 2800, highPurchasingPower: false, aliases: ["oulfa", "الولفة", "الألفة"] },
  { slug: "ain-sebaa", citySlug: "casablanca", nameAr: "عين السبع", nameFr: "Aïn Sebaâ", lat: 33.6114, lon: -7.5356, radiusMeters: 3200, highPurchasingPower: false, aliases: ["ain sebaa", "aïn sebaâ", "عين السبع"] },
  { slug: "hay-hassani", citySlug: "casablanca", nameAr: "الحي الحسني", nameFr: "Hay Hassani", lat: 33.5621, lon: -7.6788, radiusMeters: 2600, highPurchasingPower: false, aliases: ["hay hassani", "الحي الحسني"] },
  // Rabat
  { slug: "agdal", citySlug: "rabat", nameAr: "أكدال", nameFr: "Agdal", lat: 33.9985, lon: -6.8495, radiusMeters: 2200, highPurchasingPower: true, aliases: ["agdal", "اكدال", "أكدال"] },
  { slug: "hay-riad", citySlug: "rabat", nameAr: "حي الرياض", nameFr: "Hay Riad", lat: 33.9598, lon: -6.8672, radiusMeters: 2800, highPurchasingPower: true, aliases: ["hay riad", "حي الرياض"] },
  { slug: "souissi", citySlug: "rabat", nameAr: "السويسي", nameFr: "Souissi", lat: 33.9781, lon: -6.8277, radiusMeters: 3000, highPurchasingPower: true, aliases: ["souissi", "السويسي"] },
  { slug: "hassan", citySlug: "rabat", nameAr: "حسان", nameFr: "Hassan", lat: 34.0185, lon: -6.8323, radiusMeters: 2200, highPurchasingPower: true, aliases: ["hassan", "حسان"] },
  { slug: "ocean", citySlug: "rabat", nameAr: "المحيط", nameFr: "Océan", lat: 34.0228, lon: -6.8482, radiusMeters: 2000, highPurchasingPower: false, aliases: ["ocean", "océan", "المحيط"] },
  // Marrakech
  { slug: "gueliz", citySlug: "marrakech", nameAr: "كيليز", nameFr: "Guéliz", lat: 31.6358, lon: -8.0108, radiusMeters: 2500, highPurchasingPower: true, aliases: ["gueliz", "guéliz", "كيليز"] },
  { slug: "hivernage", citySlug: "marrakech", nameAr: "هيفرناج", nameFr: "Hivernage", lat: 31.6224, lon: -8.0106, radiusMeters: 2200, highPurchasingPower: true, aliases: ["hivernage", "هيفرناج"] },
  { slug: "medina-marrakech", citySlug: "marrakech", nameAr: "المدينة القديمة", nameFr: "Médina", lat: 31.6295, lon: -7.9891, radiusMeters: 2200, highPurchasingPower: true, aliases: ["medina", "médina", "المدينة القديمة"] },
  { slug: "sidi-ghanem", citySlug: "marrakech", nameAr: "سيدي غانم", nameFr: "Sidi Ghanem", lat: 31.6682, lon: -8.0372, radiusMeters: 3000, highPurchasingPower: true, aliases: ["sidi ghanem", "سيدي غانم"] },
  { slug: "targa", citySlug: "marrakech", nameAr: "تاركة", nameFr: "Targa", lat: 31.6524, lon: -8.0558, radiusMeters: 2800, highPurchasingPower: false, aliases: ["targa", "تاركة"] },
  // Tanger
  { slug: "malabata", citySlug: "tanger", nameAr: "مالاباطا", nameFr: "Malabata", lat: 35.7749, lon: -5.7755, radiusMeters: 2800, highPurchasingPower: true, aliases: ["malabata", "مالاباطا"] },
  { slug: "iberia", citySlug: "tanger", nameAr: "إيبيريا", nameFr: "Iberia", lat: 35.7797, lon: -5.8206, radiusMeters: 2000, highPurchasingPower: true, aliases: ["iberia", "ibéria", "إيبيريا"] },
  { slug: "centre-tanger", citySlug: "tanger", nameAr: "وسط المدينة", nameFr: "Centre-Ville", lat: 35.7731, lon: -5.8035, radiusMeters: 2200, highPurchasingPower: true, aliases: ["centre ville", "boulevard pasteur", "وسط المدينة"] },
  // Agadir
  { slug: "founty-sonaba", citySlug: "agadir", nameAr: "فونتي / صونابا", nameFr: "Founty / Sonaba", lat: 30.4024, lon: -9.5961, radiusMeters: 2800, highPurchasingPower: true, aliases: ["founty", "sonaba", "فونتي", "صونابا"] },
  { slug: "talborjt", citySlug: "agadir", nameAr: "تالبرجت", nameFr: "Talborjt", lat: 30.4222, lon: -9.5936, radiusMeters: 2200, highPurchasingPower: true, aliases: ["talborjt", "تالبرجت"] },
  { slug: "dakhla-agadir", citySlug: "agadir", nameAr: "حي الداخلة", nameFr: "Hay Dakhla", lat: 30.4071, lon: -9.5561, radiusMeters: 2500, highPurchasingPower: false, aliases: ["dakhla", "hay dakhla", "الداخلة"] },
  // Fes
  { slug: "ville-nouvelle-fes", citySlug: "fes", nameAr: "المدينة الجديدة", nameFr: "Ville Nouvelle", lat: 34.0372, lon: -5.0021, radiusMeters: 2600, highPurchasingPower: true, aliases: ["ville nouvelle", "champs de course", "المدينة الجديدة"] },
  { slug: "medina-fes", citySlug: "fes", nameAr: "فاس البالي / المدينة", nameFr: "Médina", lat: 34.0626, lon: -4.9765, radiusMeters: 2400, highPurchasingPower: false, aliases: ["medina", "fes el bali", "فاس البالي"] },
  { slug: "narjiss", citySlug: "fes", nameAr: "حي النرجس", nameFr: "Narjiss", lat: 34.0085, lon: -4.9854, radiusMeters: 2500, highPurchasingPower: false, aliases: ["narjiss", "النرجس"] },
  // Meknes, Oujda, Kenitra
  { slug: "hamria", citySlug: "meknes", nameAr: "حمرية", nameFr: "Hamria", lat: 33.8952, lon: -5.5468, radiusMeters: 2400, highPurchasingPower: true, aliases: ["hamria", "حمرية"] },
  { slug: "centre-oujda", citySlug: "oujda", nameAr: "وسط المدينة", nameFr: "Centre-Ville", lat: 34.6824, lon: -1.9102, radiusMeters: 2400, highPurchasingPower: false, aliases: ["centre ville", "وسط المدينة"] },
  { slug: "centre-kenitra", citySlug: "kenitra", nameAr: "وسط المدينة / المعمورة", nameFr: "Centre-Ville", lat: 34.2587, lon: -6.5831, radiusMeters: 2500, highPurchasingPower: false, aliases: ["centre ville", "maamora", "المعمورة"] }
] as const;

export function getNeighborhoodsForCity(citySlug: string): readonly MoroccanNeighborhood[] {
  if (!citySlug || citySlug === "all") return [];
  return MOROCCAN_NEIGHBORHOODS.filter((n) => n.citySlug === citySlug);
}

export function findMoroccanNeighborhood(
  citySlug: string,
  slugOrName: string
): MoroccanNeighborhood | undefined {
  const normalized = slugOrName.trim().toLowerCase();
  if (!normalized) return undefined;
  return MOROCCAN_NEIGHBORHOODS.find(
    (n) =>
      (citySlug === "all" || n.citySlug === citySlug) &&
      (n.slug === normalized ||
        n.nameFr.toLowerCase() === normalized ||
        n.nameAr === slugOrName.trim() ||
        n.aliases.some((a) => a.toLowerCase() === normalized))
  );
}

export function isHighPurchasingPowerAddress(
  citySlug: string,
  addressOrNeighborhood: string | null | undefined
): boolean {
  if (!addressOrNeighborhood) return false;
  const lower = addressOrNeighborhood.toLowerCase();
  return MOROCCAN_NEIGHBORHOODS.some(
    (n) =>
      n.highPurchasingPower &&
      (citySlug === "all" || n.citySlug === citySlug) &&
      n.aliases.some((a) => lower.includes(a.toLowerCase()))
  );
}

export function findMoroccanCity(slugOrName: string): MoroccanCity | undefined {
  const normalized = slugOrName.trim().toLowerCase();
  return MOROCCAN_CITIES.find(
    (city) =>
      city.slug === normalized ||
      city.nameFr.toLowerCase() === normalized ||
      city.nameAr === slugOrName.trim() ||
      city.aliases.some((alias) => alias.toLowerCase() === normalized)
  );
}

export function findBusinessCategory(slugOrKeyword: string): BusinessCategory | undefined {
  const normalized = slugOrKeyword.trim().toLowerCase();
  return BUSINESS_CATEGORIES.find(
    (cat) =>
      cat.slug === normalized ||
      cat.nameFr.toLowerCase() === normalized ||
      cat.nameAr === slugOrKeyword.trim() ||
      cat.searchKeywords.some((kw) => kw.toLowerCase() === normalized)
  );
}
