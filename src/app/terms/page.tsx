import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms of Service for using the Teaching Community platform.",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-gray-50 py-16 px-4">
      <div className="max-w-3xl mx-auto bg-white rounded-2xl shadow-sm border border-gray-200 p-8 md:p-12">
        <h1 className="text-3xl font-bold text-gray-900 mb-6">Terms of Service</h1>
        <div className="space-y-4 text-gray-600 text-sm leading-relaxed">
          <p>
            Welcome to Teaching Community. By accessing or using our platform, you agree to provide accurate profile and institutional information and to use our directories, job boards, and messaging features responsibly.
          </p>
          <p>
            Users are responsible for verifying credentials, job offers, and tuition agreements independently. Accounts engaging in spam, impersonation, or abuse may be suspended or removed.
          </p>
          <p>
            If you have questions or need support regarding these terms, please{" "}
            <Link href="/contact" className="text-blue-600 hover:underline font-medium">
              contact our team
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
