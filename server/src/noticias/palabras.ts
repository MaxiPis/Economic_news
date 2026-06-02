// Listas y ajustes que puedes editar a mano. Aquí no hay lógica.
// Escribe las palabras en minúscula y sin tildes. Un * al final significa
// "cualquier terminación": "arancel*" cubre arancel, aranceles, arancelario...

export const AJUSTES = {
  horas: 36, //             antigüedad máxima de una nota
  similitudMinima: 0.13, // más alto = grupos más pequeños y estrictos
  palabrasEnComun: 2, //    palabras distintivas que deben compartir dos notas
  fraccionComun: 0.2, //    una palabra en más del 20 % de las notas no distingue hechos
  maximoPorTema: 1, //      hechos del Top 5 que pueden tratar del megatema del día
};

// Para quedarse, una nota necesita una señal INTERNACIONAL en el título (o en la sección)
// y un TEMA en el título (o dos en la descripción).
export const INTERNACIONAL = `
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

export const TEMAS = `
  ataque*, atac*, guerra*, misil*, dron, drones, militar*, tropas, ejercito*, bombarde*, invasion*, ofensiva*, conflicto*,
  acuerdo*, pacto*, dialogo, alianza*, tension*, tregua, alto el fuego, paz, nuclear*, defensa, armas, arsenal, terroris*, diploma*, embajad*, cancill*, relaciones exteriores,
  consejo de seguridad, derecho internacional, sancion*, embargo, bloqueo, tratado*, cumbre, negociacion*, geopolitic*,
  eleccion*, elector*, golpe de estado, regimen, formar gobierno, parlament*, migra*, refugiad*, frontera*, protesta*, soberania,
  arancel*, comercio, comercial*, exporta*, importacion*, econom*, inflacion, recesion, pib, desempleo, empleo, deuda*, deficit,
  tasa*, banco central, bancos centrales, fed, bce, fmi, dolar, euro, yuan, divisa*, bolsa*, mercado*, accion*, wall street, inversion*,
  inversionista*, petrol*, crudo, gas, energia, energetic*, cobre, litio, oro, tierras raras, chips, semiconductor*, quiebra*,
  morosidad, fusion, regulador*, antimonopolio
`;

// Secciones del enlace. Las primeras cuentan como señal internacional.
export const SECCIONES_INTERNACIONALES = ['/mundo/', '/internacional/'];
export const SECCIONES_EXCLUIDAS = ['/magazine/', '/deportes/', '/cultura/', '/entretencion/', '/espectaculos/'];

// Formas distintas de nombrar lo mismo: [expresión, forma única]. Aquí sí van tildes.
export const EQUIVALENCIAS: [string, string][] = [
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

// Muy repetidas: sirven como palabra clave, pero no prueban que dos notas traten del mismo hecho.
export const ACTORES_FRECUENTES = 'eeuu, trump';

// Demasiado generales: nunca son palabra clave.
export const GENERICAS = `
  chile, chileno, chilena, santiago, gobierno, presidente, presidenta, ministro, ministra, ministerio, mandatario, lider, jefe, autoridad,
  pais, nacion, estado, mundo, mundial, internacional, nacional, region, regional, millon, mil, dolar, peso, ciento, cifra,
  ano, mes, semana, dia, hora, fecha, enero, febrero, marzo, abril, mayo, junio, julio, agosto, septiembre, octubre,
  noviembre, diciembre, lunes, martes, miercoles, jueves, viernes, sabado, domingo, manana, tarde, noche, fin, cierre, inicio,
  persona, ciudadano, gente, familia, grupo, empresa, sector, mercado, economia, economico, economica, politica, politico,
  parte, medio, caso, tema, forma, manera, situacion, medida, plan, proyecto, proceso, informacion, noticia, detalle, dato, declaracion,
  reunion, acuerdo, anuncio, objetivo, resultado, accion, decision, riesgo, historia, vez, serie, tipo, nivel, punto, clave, minuto, nota
`;

export const VACIAS = `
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
