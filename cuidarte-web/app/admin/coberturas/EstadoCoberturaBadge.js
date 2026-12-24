import EstadoBadge from '@/components/EstadoBadge';
import { estadosCobertura } from '@/lib/estados';
export default function EstadoCoberturaBadge({ estado }) {
  return <EstadoBadge estado={estado} catalogo={estadosCobertura} />;
}

