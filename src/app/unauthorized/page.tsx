import Link from 'next/link';

export const metadata = {
  title: 'Unauthorized | Teaching Community',
};

export default function UnauthorizedPage() {
  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center px-4 text-center">
      <h1 className="text-4xl font-bold text-gray-900 mb-3">Access Denied</h1>
      <p className="text-gray-600 max-w-md mb-6">
        You do not have permission to view this page. If you believe this is an error, please sign in with an authorized account.
      </p>
      <div className="flex gap-4">
        <Link
          href="/"
          className="px-5 py-2.5 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 transition"
        >
          Return Home
        </Link>
        <Link
          href="/dashboard"
          className="px-5 py-2.5 rounded-lg border border-gray-300 text-gray-700 font-semibold hover:bg-gray-50 transition"
        >
          Go to Dashboard
        </Link>
      </div>
    </div>
  );
}
