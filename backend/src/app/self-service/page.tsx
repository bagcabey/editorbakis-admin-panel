import { redirect } from 'next/navigation.js';

export default function SelfServicePage() {
  redirect('/?view=ayarlar');
}
