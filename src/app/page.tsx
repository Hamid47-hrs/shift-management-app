import { appConfig } from "@/lib/config/app";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-7xl items-center px-6 py-12 sm:px-10">
      <h1 className="text-3xl font-semibold sm:text-4xl">{appConfig.title}</h1>
    </main>
  );
}
