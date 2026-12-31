import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Gallery, type GalleryItem } from "@/components/memories/gallery";
import { ShareMemories } from "@/components/memories/share-memories";
import { Suspense } from "react";
import { I18nProvider } from "@/components/i18n";
import { getLang } from "@/lib/i18n/server";

export const metadata: Metadata = {
  title: "Memories preview (dev)",
  robots: { index: false },
};

const PICTURES = [
  "/avatars/man.png",
  "/logo-transparent.webp",
  "/avatars/woman.png",
];
const CAPTIONS = [
  "Tug of war",
  null,
  "Nanu with the little ones",
  "Lunch under the mango tree",
  null,
  "Cricket match",
];

const items: GalleryItem[] = Array.from({ length: 9 }, (_, i) => ({
  id: `demo-${i}`,
  type: "image",
  url: PICTURES[i % PICTURES.length],
  caption: CAPTIONS[i % CAPTIONS.length],
  shared_by: i % 2 ? "Rina Akter" : "Tanvir Hasan",
  created_at: new Date(Date.UTC(2025, 0, 10 + i)).toISOString(),
  likes: [0, 3, 12, 1, 0, 7][i % 6],
  liked: i % 3 === 1,
}));

// The gallery and the upload panel with demo photos, without needing to be signed in. Development only.
// Sending fails here (there's no account), and so do likes; choosing files, captions and the viewer all work.
export default function MemoriesPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="site mx-auto max-w-5xl space-y-8 p-8">
      <Suspense fallback={null}>
        <Localized>
          <ShareMemories
            userId="00000000-0000-4000-8000-000000000000"
            eventId="00000000-0000-4000-8000-000000000001"
          />
          <Gallery items={items} />
        </Localized>
      </Suspense>
    </div>
  );
}

async function Localized({ children }: { children: React.ReactNode }) {
  return <I18nProvider lang={await getLang()}>{children}</I18nProvider>;
}
