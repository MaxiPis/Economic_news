// Lists and settings you can edit by hand. There is no logic here.
// The words are in Spanish because they are matched against Chilean headlines.
// Write them in lowercase and without accents. A final * means "any ending": "arancel*" covers arancel, aranceles, arancelario...

export const SETTINGS = {
  hours: 36, //             maximum age of an article
  minSimilarity: 0.13, // higher = smaller, stricter groups
  sharedWords: 2, //    distinctive words two articles must share
  commonFraction: 0.2, //    a word in more than 20% of the articles does not tell events apart
  maxPerMegatopic: 1, //      Top 5 events that can be about the day's megatopic
};

// To be kept, an article needs an INTERNATIONAL signal in the title (or in the section)
// and a TOPIC in the title (or two in the description).
export const INTERNATIONAL = `
  eeuu, trump, rubio, vance, china, xi jinping, taiwan, rusia, putin, kremlin, ucrania, zelenski, ue, europa,
  europe*, alemania, aleman*, francia, frances*, macron, reino unido, britanic*, espana, espanol*, italia, italian*,
  portugal, paises bajos, suiza, suecia, noruega, dinamarca, groenlandia, polonia, hungria, grecia, turquia, vaticano,
  israel, palestina, gaza, cisjordania, libano, hezbola, hamas, iran, irak, siria, yemen, huties, arabia saudita, qatar,
  emiratos, egipto, medio oriente, ormuz, mar rojo, india, pakistan, afganistan, japon, japones*, corea, vietnam,
  indonesia, filipinas, australia, canada, canadiense*, mexico, mexican*, sheinbaum, cuba, la habana, venezuela, maduro,
  brasil, lula, argentina, milei, peru, peruan*, bolivia, colombia, petro, ecuador, paraguay, uruguay, panama, haiti,
  nicaragua, el salvador, bukele, america latina, latinoameric*, sudafrica, nigeria, sudan, congo, etiopia, africa,
  onu, otan, oea, fmi, banco mundial, ocde, omc, opep, g7, g20, brics, mercosur, fed, bce, casa blanca, pentagono,
  wall street, nasdaq, dow jones, bolsas mundiales, mercados globales, mundial*, geopolitic*
`;

export const TOPICS = `
  ataque*, atac*, guerra*, misil*, dron, drones, militar*, tropas, ejercito*, bombarde*, invasion*, ofensiva*, conflicto*,
  acuerdo*, pacto*, dialogo, alianza*, tension*, tregua, alto el fuego, paz, nuclear*, defensa, armas, arsenal, terroris*, diploma*, embajad*, cancill*, relaciones exteriores,
  consejo de seguridad, derecho internacional, sancion*, embargo, bloqueo, tratado*, cumbre, negociacion*, geopolitic*,
  eleccion*, elector*, golpe de estado, regimen, formar gobierno, parlament*, migra*, refugiad*, frontera*, protesta*, soberania,
  arancel*, comercio, comercial*, exporta*, importacion*, econom*, inflacion, recesion, pib, desempleo, empleo, deuda*, deficit,
  tasa*, banco central, bancos centrales, fed, bce, fmi, dolar, euro, yuan, divisa*, bolsa*, mercado*, accion*, wall street, inversion*,
  inversionista*, petrol*, crudo, gas, energia, energetic*, cobre, litio, oro, tierras raras, chips, semiconductor*, quiebra*,
  morosidad, fusion, regulador*, antimonopolio
`;

// Sections of the link. The first ones count as an international signal.
export const INTERNATIONAL_SECTIONS = ['/mundo/', '/internacional/'];
export const EXCLUDED_SECTIONS = ['/magazine/', '/deportes/', '/cultura/', '/entretencion/', '/espectaculos/'];

// Different ways to name the same thing: [expression, single form]. Accents do matter here.
export const EQUIVALENCES: [string, string][] = [
  ['EE\\.? ?UU\\.?|Estados Unidos|estadounidenses?|norteamerican[oa]s?|Casa Blanca', 'EEUU'],
  ['Uni[oó]n Europea|UE', 'UE'],
  ['Naciones Unidas|ONU', 'ONU'],
  ['Reserva Federal|Fed', 'Fed'],
  ['cuban[oa]s?', 'Cuba'],
  ['rus[oa]s?', 'Rusia'],
  ['chin[oa]s?', 'China'],
  ['iran[ií](?:es)?', 'Irán'],
  ['israel[ií](?:es)?', 'Israel'],
  ['palestin[oa]s?', 'Palestina'],
  ['ucranian[oa]s?', 'Ucrania'],
  ['venezolan[oa]s?', 'Venezuela'],
  ['brasileñ[oa]s?', 'Brasil'],
  ['argentin[oa]s?', 'Argentina'],
  ['bombardeos?', 'ataque'],
];

// Very common: they work as keywords, but do not prove that two articles cover the same event.
export const FREQUENT_ACTORS = 'eeuu, trump';

// Too general: they are never keywords.
export const GENERIC = `
  chile, chileno, chilena, santiago, gobierno, presidente, presidenta, ministro, ministra, ministerio, mandatario, lider, jefe, autoridad,
  pais, nacion, estado, mundo, mundial, internacional, nacional, region, regional, millon, mil, dolar, peso, ciento, cifra,
  ano, mes, semana, dia, hora, fecha, enero, febrero, marzo, abril, mayo, junio, julio, agosto, septiembre, octubre,
  noviembre, diciembre, lunes, martes, miercoles, jueves, viernes, sabado, domingo, manana, tarde, noche, fin, cierre, inicio,
  persona, ciudadano, gente, familia, grupo, empresa, sector, mercado, economia, economico, economica, politica, politico,
  parte, medio, caso, tema, forma, manera, situacion, medida, plan, proyecto, proceso, informacion, noticia, detalle, dato, declaracion,
  reunion, acuerdo, anuncio, objetivo, resultado, accion, decision, riesgo, historia, vez, serie, tipo, nivel, punto, clave, minuto, nota
`;

export const STOP_WORDS = `
  a, al, algo, alguna, alguno, ante, antes, asi, aun, aunque, bajo, bien, cabo, cada, casi, como, con, contra, cual, cuales, cuando, cuanto, cuyo, cuya,
  de, del, desde, donde, dos, durante, e, el, ella, ellos, en, entre, era, eran, es, esa, ese, eso, esta, estas, estan, estar, este, esto, estos, fue, fueron,
  ha, habia, habra, habria, hace, hacer, hacia, haber, han, hasta, hay, he, hizo, hoy, la, las, le, les, lo, los, luego, mas, me, mediante, menos,
  mientras, mismo, misma, muy, nada, ni, no, nos, nosotro, nuestro, nuestra, o, os, otro, otra, para, pero, poco, por, porque, primera, primer, primero, pese,
  puede, pueden, podria, que, quien, quienes, se, sea, segun, segundo, ser, sera, seria, si, sido, siempre, sigue, sin, sobre, solo, son, su, sus, tal, tambien,
  tan, tanto, te, tener, ten, tiene, tienen, tenia, toda, todo, tras, tres, tu, un, una, uno, unas, unos, us, usd, va, van, varia, vario, y, ya, yo, xiv,
  ayer, ahora, ademas, aqui, alla, ultimo, ultima, nuevo, nueva, gran, grande, mayor, mejor, menor, peor, proximo, proxima, reciente, principal,
  asegura, aseguro, afirma, afirmo, dice, dijo, dicho, senala, senalo, sostiene, sostuvo, advierte, advirtio, anuncia, anuncio, informa, informo,
  explica, explico, indica, indico, destaca, destaco, confirma, confirmo, denuncia, denuncio, revela, revelan, revelo, considera, considero, califica, califico,
  pide, pidio, busca, busco, llama, llamo, llega, llego, realiza, realizo, realizada, mantiene, mantuvo, queda, quedo, permite, permitio, incluye, incluida, deja, dejo,
  cuenta, da, dar, dio, debe, deben, estaria, hecho, parece, podra, quiere, saber, sabe, tomar, vivo, posible, defendio, defiende, ver, hara, sean, tenga, haya, presenta, presento, publica, publico
`;
