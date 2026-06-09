import { Header } from "./header";
import { BottomNav } from "./bottom-nav";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main className="pb-16 pt-14">{children}</main>
      <BottomNav />
    </>
  );
}
