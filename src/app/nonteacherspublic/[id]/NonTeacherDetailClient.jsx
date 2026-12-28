'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import NonTeacherProfileView from '@/components/NonTeacherProfileView';

export default function NonTeacherDetailClient({ profile, isAdmin = false, canMessage = false }) {
  return (
    <div className="min-h-screen bg-gray-50/50 pb-20">
      <div className="bg-white border-b sticky top-0 z-30 shadow-sm/50 backdrop-blur-md bg-white/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link
            href="/nonteacherspublic"
            className="flex items-center text-gray-500 hover:text-blue-600 transition font-medium text-sm group"
          >
            <div className="w-8 h-8 rounded-full bg-gray-100 group-hover:bg-blue-50 flex items-center justify-center mr-2 transition-colors">
              <ArrowLeft className="w-4 h-4" />
            </div>
            Back to Directory
          </Link>
          <div className="text-sm text-gray-400 font-mono">Public View</div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12">
        <NonTeacherProfileView profile={profile} isAdmin={isAdmin} canMessage={canMessage} />
      </div>
    </div>
  );
}
