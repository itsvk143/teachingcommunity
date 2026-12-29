'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import ConsultantProfileView from '@/components/ConsultantProfileView';

export default function ConsultantDetailClient({ consultant, canEdit = false }) {
  return (
    <div className="min-h-screen bg-gray-50/50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <Link
          href="/consultants"
          className="inline-flex items-center text-sm font-medium text-gray-500 hover:text-gray-800 transition"
        >
          <ArrowLeft className="w-4 h-4 mr-1" /> Back to Consultants
        </Link>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden p-6 sm:p-8">
          <ConsultantProfileView consultant={consultant} canEdit={canEdit} />
        </div>
      </div>
    </div>
  );
}
