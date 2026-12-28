import { Loading, Logo, ThemeToggle } from "./ui/index.jsx";

// The frame of the pages outside the dashboard, such as signing in.
export default function AuthPage({ title, intro, children }) {
  return (
    <main className="flex min-h-screen flex-col items-center px-4 py-6">
      <div className="flex w-full max-w-md justify-end">
        <ThemeToggle />
      </div>
      <div className="my-auto w-full max-w-md py-4">
        <section aria-label={title} className="rounded-lg border border-line bg-surface p-6 sm:p-8">
          <Logo note="Department management" />
          <h1 className="mt-6 text-xl font-bold">{title}</h1>
          <p className="mb-6 mt-1 text-[15px] text-muted">{intro}</p>
          {children}
        </section>
        <p className="mt-5 text-center text-sm text-muted">
          Department of Computer Science and Engineering
          <br />
          Jahangirnagar University
        </p>
      </div>
    </main>
  );
}

// Shown while the saved session is checked.
export function LoadingPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <Loading />
    </main>
  );
}
