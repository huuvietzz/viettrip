'use client';
import { useSearchParams } from 'next/navigation';
import TourFormView from './TourFormView';

export default function TourFormKeyed() {
  const sp = useSearchParams();
  return <TourFormView key={sp.toString()} />;
}
