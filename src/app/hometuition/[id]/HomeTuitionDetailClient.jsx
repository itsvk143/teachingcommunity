'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { MapPin, Phone, User, BookOpen, ArrowLeft, Send } from 'lucide-react';

export default function HomeTuitionDetailClient({ post, postId }) {
  const { data: session } = useSession();
  const [enquiryText, setEnquiryText] = useState('');
  const [sendingEnquiry, setSendingEnquiry] = useState(false);
  const [enquiryStatus, setEnquiryStatus] = useState(null);

  const handleSendEnquiry = async (e) => {
    e.preventDefault();
    if (!enquiryText.trim()) return;
    setSendingEnquiry(true);
    setEnquiryStatus(null);
    try {
      const res = await fetch(`/api/hometuition/${postId}/enquire`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: enquiryText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEnquiryStatus({ ok: false, text: data.error || 'Failed to send enquiry' });
      } else {
        setEnquiryStatus({ ok: true, text: data.message || 'Enquiry sent!' });
        setEnquiryText('');
      }
    } catch {
      setEnquiryStatus({ ok: false, text: 'Network error while sending enquiry.' });
    } finally {
      setSendingEnquiry(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto">
        <Link
          href="/hometuition"
          className="inline-flex items-center text-gray-600 hover:text-blue-600 mb-6 transition-colors"
        >
          <ArrowLeft className="w-5 h-5 mr-2" />
          Back to List
        </Link>

        <div className="bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden">
          <div className="bg-gradient-to-r from-blue-600 to-indigo-700 px-8 py-8 text-white">
            <h1 className="text-3xl md:text-4xl font-bold mb-2">{post.subject} Tuition</h1>
            <div className="flex flex-wrap gap-4 mt-4">
              {post.classGrade && (
                <span className="bg-white/20 backdrop-blur-sm px-4 py-1.5 rounded-full text-sm font-medium border border-white/30">
                  {post.classGrade}
                </span>
              )}
              {post.mode && (
                <span className="bg-white/20 backdrop-blur-sm px-4 py-1.5 rounded-full text-sm font-medium border border-white/30">
                  {post.mode}
                </span>
              )}
              {post.tuitionType && (
                <span className="bg-white/20 backdrop-blur-sm px-4 py-1.5 rounded-full text-sm font-medium border border-white/30">
                  {post.tuitionType}
                </span>
              )}
            </div>
          </div>

          <div className="p-8 grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="md:col-span-2 space-y-8">
              <section>
                <h2 className="text-lg font-semibold text-gray-900 border-b pb-2 mb-4 flex items-center">
                  <BookOpen className="w-5 h-5 mr-2 text-blue-600" />
                  Requirement Details
                </h2>
                <div className="space-y-4 text-gray-700">
                  {post.studentGender && (
                    <p>
                      <span className="font-medium text-gray-900">Student Gender:</span> {post.studentGender}
                    </p>
                  )}
                  {post.tutorGenderPreference && (
                    <p>
                      <span className="font-medium text-gray-900">Tutor Preference:</span> {post.tutorGenderPreference}
                    </p>
                  )}
                  <p>
                    <span className="font-medium text-gray-900">Budget:</span> {post.budget || 'Not Disclosed'}
                  </p>
                  <p>
                    <span className="font-medium text-gray-900">Description:</span> <br />
                    {post.description || 'No additional details provided.'}
                  </p>
                </div>
              </section>

              <section>
                <h2 className="text-lg font-semibold text-gray-900 border-b pb-2 mb-4 flex items-center">
                  <MapPin className="w-5 h-5 mr-2 text-blue-600" />
                  Location
                </h2>
                <p className="text-gray-700">
                  {post.location}
                  {post.city ? `, ${post.city}` : ''}
                  {post.state ? `, ${post.state}` : ''}
                </p>
              </section>
            </div>

            <div className="md:col-span-1">
              <div className="bg-gray-50 p-6 rounded-xl border border-gray-200 sticky top-8">
                <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center">
                  <User className="w-5 h-5 mr-2 text-blue-600" />
                  Posted By
                </h3>
                <div className="space-y-4 mb-6">
                  <p className="text-gray-700 font-medium">{post.name}</p>
                  <p className="text-gray-500 text-xs">
                    Posted on {post.createdAt ? new Date(post.createdAt).toLocaleDateString() : ''}
                  </p>
                </div>

                {post.contact && post.canViewContact ? (
                  <>
                    <a
                      href={`tel:${post.contact}`}
                      className="w-full text-center bg-blue-600 text-white font-bold py-3 rounded-lg hover:bg-blue-700 transition shadow-md flex items-center justify-center"
                    >
                      <Phone className="w-5 h-5 mr-2" />
                      Call Now
                    </a>
                    <p className="text-center text-gray-500 text-xs mt-3 mb-4">Click to call directly</p>
                  </>
                ) : (
                  <p className="text-xs text-gray-600 bg-white border border-gray-200 rounded-lg p-3 mb-4">
                    Phone contact is kept private. Send a verified in-app enquiry below.
                  </p>
                )}

                {session?.user ? (
                  <form onSubmit={handleSendEnquiry} className="space-y-3 mt-2">
                    <textarea
                      required
                      minLength={5}
                      maxLength={1500}
                      rows={3}
                      value={enquiryText}
                      onChange={(e) => setEnquiryText(e.target.value)}
                      placeholder="Introduce your qualification, experience, and availability..."
                      className="w-full p-2.5 text-sm border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                    {enquiryStatus && (
                      <p
                        className={`text-xs p-2 rounded ${
                          enquiryStatus.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'
                        }`}
                      >
                        {enquiryStatus.text}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={sendingEnquiry}
                      className="w-full py-2.5 bg-gray-900 text-white rounded-lg font-semibold text-sm hover:bg-gray-800 transition flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      <Send className="w-4 h-4" />
                      {sendingEnquiry ? 'Sending...' : 'Send Tuition Enquiry'}
                    </button>
                  </form>
                ) : (
                  <Link
                    href={`/login?callbackUrl=/hometuition/${postId}`}
                    className="block w-full text-center bg-gray-900 text-white font-semibold py-2.5 rounded-lg hover:bg-gray-800 transition text-sm"
                  >
                    Sign in as Educator to Enquire
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
