import { Header } from "@/components/public/Header";
import { Footer } from "@/components/public/Footer";
import { NotFoundView } from "@/components/public/NotFoundView";

export default function RootNotFound() {
  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Header />
      <main className="flex-1">
        <NotFoundView />
      </main>
      <Footer />
    </div>
  );
}
