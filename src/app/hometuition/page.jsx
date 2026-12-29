import dbConnect from '@/lib/dbConnect';
import HomeTuition from '@/model/HomeTuition';
import HomeTuitionListClient from './HomeTuitionListClient';
import { getViewerAccess, sanitizeHomeTuitionRecord } from '@/lib/privacy';

export const dynamic = 'force-dynamic';

export async function generateMetadata(props) {
  const sp = props?.searchParams ? await props.searchParams : {};
  const city = typeof sp?.city === 'string' ? sp.city.trim() : '';
  const state = typeof sp?.state === 'string' ? sp.state.trim() : '';
  const location = [city, state].filter(Boolean).join(', ');

  return {
    title: location ? `Home Tuitions in ${location}` : 'Home Tuitions Directory',
    description: location
      ? `Browse verified home tuition and private tutor opportunities in ${location} on TeachingCommunity.`
      : 'Find verified home tuition opportunities across India and connect directly with students and parents.',
  };
}

export default async function HomeTuitionPage() {
  let initialPosts = [];
  try {
    await dbConnect();
    const viewer = await getViewerAccess();
    const query = viewer.isAdmin ? {} : { isApproved: { $ne: false } };
    const posts = await HomeTuition.find(query)
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    initialPosts = JSON.parse(
      JSON.stringify(posts.map((p) => sanitizeHomeTuitionRecord(p, viewer)))
    );
  } catch (error) {
    console.error('Failed to fetch home tuitions on server:', error);
  }

  return <HomeTuitionListClient initialPosts={initialPosts} />;
}
