// Listy z makiety. Własne pozycje są osobno, w pamięci telefonu.
'use strict';

const REGIONY = {
  "Polska": ["Lubuskie", "Dolny Śląsk", "Małopolska", "Podkarpacie", "Lubelszczyzna", "Zachodniopomorskie"],
  "Francja": ["Alzacja", "Bordeaux", "Burgundia", "Szampania", "Dolina Loary", "Dolina Rodanu", "Langwedocja", "Prowansja"],
  "Włochy": ["Toskania", "Piemont", "Wenecja Euganejska", "Sycylia", "Apulia", "Abruzja"],
  "Hiszpania": ["Rioja", "Ribera del Duero", "Priorat", "Rías Baixas", "La Mancha"],
  "Portugalia": ["Douro", "Alentejo", "Dão", "Vinho Verde"],
  "Niemcy": ["Mozela", "Rheingau", "Palatynat", "Badenia", "Frankonia"],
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
  "Albariño", "Barbera", "Blaufränkisch", "Cabernet Franc", "Cabernet Sauvignon", "Carménère", "Chardonnay", "Chenin Blanc", "Dornfelder", "Furmint", "Gamay", "Gewürztraminer", "Grenache", "Grüner Veltliner", "Johanniter", "Malbec", "Merlot", "Montepulciano", "Muscat", "Nebbiolo", "Nero d'Avola", "Pinot Blanc", "Pinot Gris", "Pinot Noir", "Pinotage", "Primitivo", "Regent", "Riesling", "Rondo", "Sangiovese", "Saperavi", "Sauvignon Blanc", "Solaris", "Souvignier Gris", "Syrah", "Tempranillo", "Torrontés", "Touriga Nacional", "Viognier", "Zinfandel", "Zweigelt"
];
