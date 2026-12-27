export const dynamic = 'force-dynamic';

import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { checkUserSuspension } from '@/lib/security';
import { getAllowedDiscussionCategories } from '@/lib/discussionCategories';
import NewDiscussionClient from './NewDiscussionClient';

export default async function NewDiscussionPage() {
  const session = await getServerSession(authOptions);
  const userRole = session?.user?.role;

  if (!session?.user) {
    return (
      <NewDiscussionClient
        accessState="unauthenticated"
        allowedCategories={[]}
      />
    );
  }

  if (!userRole || userRole === 'user') {
    return (
      <NewDiscussionClient
        accessState="unregistered"
        allowedCategories={[]}
      />
    );
  }

  if (userRole !== 'admin') {
    const suspension = await checkUserSuspension(session.user.id, session.user.email);
    if (suspension.suspended) {
      return (
        <NewDiscussionClient
          accessState="suspended"
          suspensionMessage={
            suspension.message || 'Your account is currently suspended from creating new discussions.'
          }
          allowedCategories={[]}
        />
      );
    }
  }

  return (
    <NewDiscussionClient
      accessState="active"
      allowedCategories={getAllowedDiscussionCategories(userRole)}
    />
  );
}
