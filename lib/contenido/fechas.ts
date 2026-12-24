import 'server-only';
import { supabaseActivo } from '@/lib/supabase/config';
import { supabasePublico } from '@/lib/supabase/servidor';
import type { NombreSeccion } from './predeterminado';

/** Cuándo se guardó por última vez cada sección desde la administración (para el sitemap). */
export async function contenidoActualizado(): Promise<Partial<Record<NombreSeccion, string>>> {
  if (!supabaseActivo) return {};
  try {
    const { data } = await supabasePublico()!.from('contenido').select('seccion, actualizado_en');
    return Object.fromEntries((data ?? []).map(f => [f.seccion as string, f.actualizado_en as string]));
  } catch {
    return {};
  }
}
