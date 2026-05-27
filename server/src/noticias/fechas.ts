// Fechas en hora de Chile. Un "día" siempre es un texto AAAA-MM-DD.

/** Fecha y hora de Chile, por ejemplo "2026-12-30 08:15". */
export const horaChile = (fecha: Date) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santiago', dateStyle: 'short', timeStyle: 'short' }).format(fecha);

export const diaChile = (fecha: Date) => horaChile(fecha).slice(0, 10);

export function sumarDias(dia: string, cantidad: number): string {
  const fecha = new Date(`${dia}T12:00:00Z`);
  fecha.setUTCDate(fecha.getUTCDate() + cantidad);
  return fecha.toISOString().slice(0, 10);
}

/** Último segundo de un día en Chile. Prueba los dos horarios del país (invierno y verano). */
export function finDelDia(dia: string): Date {
  const opciones = ['-04:00', '-03:00'].map((zona) => new Date(`${dia}T23:59:59${zona}`));
  const fin = opciones.find((f) => !Number.isNaN(f.getTime()) && horaChile(f) === `${dia} 23:59`);
  if (!fin) throw new Error(`"${dia}" no es una fecha válida. Usa el formato AAAA-MM-DD.`);
  return fin;
}
