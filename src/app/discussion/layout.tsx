import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Community Forum',
  description: 'Authenticated discussion forum for TeachingCommunity members.',
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default function DiscussionLayout({ children }: { children: React.ReactNode }) {
  return children;
}
