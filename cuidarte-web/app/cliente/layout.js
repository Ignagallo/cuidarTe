import PortalLayout from '@/components/PortalLayout';

export default function Layout({ children }) {
  return <PortalLayout role="cliente">{children}</PortalLayout>;
}
