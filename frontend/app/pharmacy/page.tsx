import { OrderButton } from '../../components/OrderButton';
import { api } from '../../lib/api';

// ISR: the product list is rebuilt at most every 60 s.
export const revalidate = 60;

export default async function Pharmacy() {
  const products = await api<{ id: number; name: string; price: number }[]>('/products', { next: { revalidate: 60 } }).catch(() => []);
  return (<><h1>Pharmacy</h1>
    {products.map(p => (<section className="panel" key={p.id}><b>{p.name}</b> <span className="price">{p.price} EGP</span><OrderButton productId={p.id} /></section>))}</>);
}
