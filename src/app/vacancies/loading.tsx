export default function VacanciesLoading() {
  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4 sm:px-6 font-sans">
      <div className="max-w-7xl mx-auto space-y-6 animate-pulse">
        <div className="h-12 w-72 bg-gray-200 rounded-xl" />
        <div className="h-16 bg-white rounded-xl border border-gray-200" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="bg-white rounded-xl border border-gray-100 p-6 h-72 space-y-4">
              <div className="flex justify-between">
                <div className="h-12 w-12 bg-gray-200 rounded-lg" />
                <div className="h-6 w-20 bg-gray-100 rounded-full" />
              </div>
              <div className="h-5 bg-gray-200 rounded w-3/4" />
              <div className="h-4 bg-gray-100 rounded w-1/2" />
              <div className="h-16 bg-gray-100 rounded" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
