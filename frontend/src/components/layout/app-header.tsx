export function AppHeader() {
  return (
    <header className="border-b bg-card">
      <div className="app-container flex items-center py-5">
        <a
          href="/"
          aria-label="Daily Hub — главная"
          className="rounded-sm font-serif text-2xl font-semibold tracking-tight text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-card"
        >
          Daily Hub
        </a>
      </div>
    </header>
  );
}
