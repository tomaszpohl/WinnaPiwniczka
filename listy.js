// Listy z makiety. Własne pozycje są osobno, w pamięci telefonu.
'use strict';

const REGIONY = {
  "Polska": ["Lubuskie", "Dolny Śląsk", "Małopolska", "Podkarpacie", "Lubelszczyzna", "Zachodniopomorskie"],
  "Francja": ["Alzacja", "Bordeaux", "Burgundia", "Szampania", "Dolina Loary", "Dolina Rodanu", "Langwedocja", "Prowansja"],
  "Włochy": ["Toskania", "Piemont", "Wenecja Euganejska", "Sycylia", "Apulia", "Abruzja"],
  "Hiszpania": ["Rioja", "Ribera del Duero", "Priorat", "Rías Baixas", "La Mancha"],
  "Portugalia": ["Douro", "Alentejo", "Dão", "Vinho Verde", "Tejo"],
  "Niemcy": ["Mozela", "Rheingau", "Palatynat", "Badenia", "Frankonia", "Rheinhessen"],
  "Austria": ["Dolna Austria", "Burgenland", "Styria"],
  "Węgry": ["Tokaj", "Eger", "Villány"],
  "Gruzja": ["Kachetia", "Imeretia"],
  "Chile": ["Dolina Maipo", "Dolina Colchagua", "Dolina Casablanca"],
  "Argentyna": ["Mendoza", "Salta", "Patagonia"],
  "USA": ["Kalifornia", "Oregon", "Waszyngton"],
  "Australia": ["Barossa Valley", "McLaren Vale", "Margaret River"],
  "Nowa Zelandia": ["Marlborough", "Central Otago"],
  "RPA": ["Stellenbosch", "Swartland"],
  "Mołdawia": ["Codru", "Valul lui Traian", "Ștefan Vodă"],
  "Rumunia": ["Dealu Mare", "Mołdawia Rumuńska", "Transylwania"],
  "Bułgaria": ["Nizina Tracka", "Dolina Strumy", "Nizina Naddunajska"],
  "Czechy": ["Morawy", "Bohemia"],
  "Słowacja": ["Małokarpacki", "Nitrzański", "Tokaj Słowacki"],
  "Słowenia": ["Primorska", "Podravje", "Posavje"],
  "Chorwacja": ["Istria", "Dalmacja", "Slawonia"],
  "Grecja": ["Nemea", "Naoussa", "Santorini", "Kreta"],
  "Izrael": ["Galilea", "Wzgórza Judzkie"]
};

const SZCZEPY = [
  "Albariño", "Barbera", "Blaufränkisch", "Bronner", "Cabernet Franc", "Cabernet Sauvignon", "Carménère", "Castelão", "Chardonnay", "Chenin Blanc", "Dornfelder", "Furmint", "Gamay", "Gewürztraminer", "Grenache", "Grüner Veltliner", "Johanniter", "Malbec", "Merlot", "Montepulciano", "Muscaris", "Muscat", "Nebbiolo", "Nero d'Avola", "Pinot Blanc", "Pinot Gris", "Pinot Noir", "Pinotage", "Primitivo", "Regent", "Riesling", "Rkaciteli", "Rondo", "Sangiovese", "Saperavi", "Sauvignon Blanc", "Solaris", "Souvignier Gris", "Syrah", "Tempranillo", "Torrontés", "Touriga Nacional", "Trincadeira", "Viognier", "Zinfandel", "Zweigelt"
];

// Najczęstszy kolor wina ze szczepu. Tylko podpowiedź, bo z jednego szczepu powstają różne wina.
const KOLOR_SZCZEPU = {
  "czerwone": ["Barbera", "Blaufränkisch", "Cabernet Franc", "Cabernet Sauvignon", "Carménère", "Castelão", "Dornfelder", "Gamay", "Grenache", "Malbec", "Merlot", "Montepulciano", "Nebbiolo", "Nero d'Avola", "Pinot Noir", "Pinotage", "Primitivo", "Regent", "Rondo", "Sangiovese", "Saperavi", "Syrah", "Tempranillo", "Touriga Nacional", "Trincadeira", "Zinfandel", "Zweigelt"],
  "białe": ["Albariño", "Bronner", "Chardonnay", "Chenin Blanc", "Furmint", "Gewürztraminer", "Grüner Veltliner", "Johanniter", "Muscaris", "Muscat", "Pinot Blanc", "Pinot Gris", "Riesling", "Rkaciteli", "Sauvignon Blanc", "Solaris", "Souvignier Gris", "Torrontés", "Viognier"]
};
