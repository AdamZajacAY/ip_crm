import { Sidebar } from "@/components/Sidebar";
import { Toaster } from "@/components/ui/Toaster";
import { requireUser } from "@/server/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="min-h-screen lg:flex">
      <Sidebar user={{ fullName: user.fullName, role: user.role, position: user.position }} />
      <main className="min-w-0 flex-1 px-5 py-7 sm:px-8 lg:px-11 lg:py-9">
        <div className="mx-auto max-w-[1320px]">{children}</div>
      </main>
      <Toaster />
    </div>
  );
}
