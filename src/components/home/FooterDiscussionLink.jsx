'use client';

import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { MessageSquare } from 'lucide-react';

export default function FooterDiscussionLink() {
  const { data: session } = useSession();
  const role = session?.user?.role;
  const canAccessDiscussion = Boolean(session?.user && role && role !== 'user');

  if (!canAccessDiscussion) {
    return null;
  }

  return (
    <Link
      href="/discussion"
      aria-label="Join TeachingCommunity Discussions"
      className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center text-gray-600 hover:bg-blue-600 hover:text-white transition-colors"
    >
      <MessageSquare className="w-4 h-4" aria-hidden="true" />
    </Link>
  );
}
