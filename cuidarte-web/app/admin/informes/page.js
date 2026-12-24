'use client';
import {useContext} from 'react';
import AdminAuthContext from '@/components/AdminAuthContext';
import InformesPanel from '@/components/InformesPanel';

export default function Informes() {
  const {currentUser}=useContext(AdminAuthContext);
  return <InformesPanel role={currentUser.rol} standalone/>;
}
