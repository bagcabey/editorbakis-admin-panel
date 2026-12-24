import { redirect } from 'next/navigation.js';
import SelfServicePanel from '../self-service-panel.js';

export default function SelfServicePage() {
  redirect('/?view=ayarlar');
  return <SelfServicePanel />;
}
