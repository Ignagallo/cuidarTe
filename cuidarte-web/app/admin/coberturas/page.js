import {redirect} from 'next/navigation';
export default async function Coberturas({searchParams}) {
  redirect('/admin/finanzas?'+new URLSearchParams(await searchParams));
}
