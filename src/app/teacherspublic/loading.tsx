export default function TeachersLoading() {
  return (
    <div className="min-h-screen bg-gray-50/50 py-8 px-4 sm:px-6 font-sans">
      <div className="max-w-7xl mx-auto space-y-6 animate-pulse">
        <div className="h-10 w-64 bg-gray-200 rounded-lg" />
        <div className="h-16 bg-white rounded-xl border border-gray-200" />
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="bg-white rounded-2xl border border-gray-200 p-5 h-64 space-y-4">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-full bg-gray-200 shrink-0" />
                <div className="space-y-2 flex-1">
                  <div className="h-4 bg-gray-200 rounded w-3/4" />
                  <div className="h-3 bg-gray-100 rounded w-1/2" />
                </div>
              </div>
              <div className="h-3 bg-gray-100 rounded w-full" />
              <div className="h-3 bg-gray-100 rounded w-2/3" />
              <div className="h-10 bg-gray-100 rounded-xl mt-auto" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
