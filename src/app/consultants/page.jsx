import dbConnect from '@/lib/dbConnect';
import Consultant from '@/model/Consultant';
import ConsultantsClient from './ConsultantsClient';
import { getViewerAccess, sanitizeConsultantRecord } from '@/lib/privacy';

export const dynamic = 'force-dynamic';

export async function generateMetadata(props) {
  const sp = props?.searchParams ? await props.searchParams : {};
  const city = typeof sp?.city === 'string' ? sp.city.trim() : '';
  const state = typeof sp?.state === 'string' ? sp.state.trim() : '';
  const location = [city, state].filter(Boolean).join(', ');

  return {
    title: location ? `Education Job Consultants in ${location}` : 'Job Consultants Directory',
    description: location
      ? `Connect with verified academic hiring consultants and recruitment agencies in ${location}.`
      : 'Connect with trusted education hiring consultants and recruitment agencies across India.',
  };
}

export default async function ConsultantsDirectoryPage() {
  let initialConsultants = [];
  try {
    await dbConnect();
    const viewer = await getViewerAccess();
    const query = viewer.isAdmin ? {} : { is_approved: { $ne: false } };
    const consultants = await Consultant.find(query)
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    initialConsultants = JSON.parse(
      JSON.stringify(consultants.map((c) => sanitizeConsultantRecord(c, viewer)))
    );
  } catch (error) {
    console.error('Failed to fetch consultants on server:', error);
  }

  return <ConsultantsClient initialConsultants={initialConsultants} />;
}
