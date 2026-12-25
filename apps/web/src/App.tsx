const apiUrl = import.meta.env.VITE_API_URL ?? "http://localhost:4000/api/v1";

export default function App() {
  return (
    <main className="min-h-screen bg-slate-50 px-6 py-16 text-slate-900">
      <section className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-10 shadow-sm">
        <div className="mb-8 flex items-center gap-3">
          <div className="grid size-10 place-items-center rounded-xl bg-indigo-600 font-bold text-white">D</div>
          <span className="text-lg font-semibold tracking-tight">DevFlow</span>
          <span className="ml-auto rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">Workspace foundation</span>
        </div>
        <p className="mb-3 text-sm font-semibold uppercase tracking-[0.16em] text-indigo-600">A calmer way to ship</p>
        <h1 className="max-w-xl text-4xl font-semibold tracking-tight">Good work moves forward together.</h1>
        <p className="mt-4 max-w-xl leading-7 text-slate-600">
          DevFlow brings your team’s projects and day-to-day work into one clear space. The workspace is being set up now.
        </p>
        <div className="mt-8 flex items-center gap-2 text-sm text-slate-500">
          <span className="size-2 rounded-full bg-emerald-500" aria-hidden="true" />
          Web app ready · API base: <code className="rounded bg-slate-100 px-2 py-1 text-xs">{apiUrl}</code>
        </div>
      </section>
    </main>
  );
}
