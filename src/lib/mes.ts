// Mês corrente no horário de Campo Grande (UTC-4): é ele que decide quando os "X" das fotos usadas somem.

/** "2026-12" para uma data, no horário de Campo Grande. */
export function mesDe(data: Date): string {
  return new Date(data.getTime() - 4 * 3600e3).toISOString().slice(0, 7);
}

export type RegistroUsadas = { mes: string; fotos: Record<string, string> };

/** Fotos usadas no mês de `agora` (registro de outro mês = nenhuma: virou o mês, os X somem). */
export function usadasNoMes(reg: RegistroUsadas | null, agora: Date): Record<string, string> {
  return reg && reg.mes === mesDe(agora) ? reg.fotos : {};
}

/** Registro com a foto marcada como usada agora (começa do zero se o mês virou). */
export function marcar(reg: RegistroUsadas | null, foto: string, agora: Date): RegistroUsadas {
  return { mes: mesDe(agora), fotos: { ...usadasNoMes(reg, agora), [foto]: agora.toISOString() } };
}
