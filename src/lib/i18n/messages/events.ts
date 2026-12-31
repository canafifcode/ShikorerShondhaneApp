import { messages } from "../core";

const bnNum = (n: number) => n.toLocaleString("bn-BD");

export const events = messages({
  en: {
    list: {
      title: "Picnics & memories",
      intro:
        "Every year's picnic, with the photos and videos the family has shared.",
      none: "No picnics yet. An admin can add one from the admin panel.",
      shared: (n: number) => `${n} ${n === 1 ? "memory" : "memories"} shared`,
      noPhotos: "No photos yet",
    },
    status: { ongoing: "Happening now", upcoming: "Upcoming" },
    page: {
      back: "← All picnics",
      membersOnly:
        "Photos and videos from our picnics are only for family members.",
      logInToSee: "Log in to see them",
      join: "Join the family site",
      notYet: "You can share photos and videos here once the picnic begins.",
      closed:
        "This picnic isn't taking new photos and videos. Ask an admin if you have some to add.",
      memories: "Memories",
      loadError: "We couldn't load the photos. Please refresh the page.",
      showMore: "Show more",
      empty: "No photos or videos yet.",
      yourUploads: "Your uploads",
      yourUploadsHint:
        "Only you and the admins can see these until they're approved.",
      pending: "Waiting for approval",
      rejected: "Not approved",
    },
    share: {
      title: "Share your photos and videos",
      intro: (img: number, vid: number) =>
        `An admin looks at everything before the family can see it. Photos up to ${img} MB, videos up to ${vid} MB.`,
      drag: "Drag photos and videos here, or",
      choose: "Choose files",
      chooseLabel: "Choose photos and videos",
      tooMany: (n: number) =>
        `You can share up to ${n} at a time. Send these, then add more.`,
      caption: "Caption (optional)",
      captionFor: (name: string) => `Caption for ${name}`,
      send: (n: number) => `Send ${n} for approval`,
      clearAll: "Clear all",
      uploading: (i: number, n: number) => `Uploading ${i} of ${n}…`,
      preparing: "Preparing photos…",
      saving: "Saving…",
      uploadFailed: (name: string, why: string) =>
        `“${name}” didn't upload (${why}). Nothing was sent; please try again.`,
      thanks: (n: number) =>
        `Thank you! ${n === 1 ? "Your file was" : `${n} files were`} sent. They'll appear here once an admin approves them.`,
      photo: "Photo",
    },
    files: {
      type: (name: string) =>
        `“${name}” isn't a photo or video we can show (use JPG, PNG, WebP, HEIC, MP4, MOV or WebM).`,
      size: (name: string, kind: "image" | "video", limit: number) =>
        `“${name}” is too big. ${kind === "image" ? "Photos" : "Videos"} must be under ${limit} MB.`,
      empty: (name: string) => `“${name}” is empty.`,
    },
    viewer: {
      open: (video: boolean, caption: string | null) =>
        `Open ${video ? "video" : "photo"}${caption ? `: ${caption}` : ""}`,
      label: "Photo viewer",
      openOriginal: "Open original",
      previous: "Previous",
      next: "Next",
      sharedBy: (name: string) => `Shared by ${name}`,
      like: "Like",
      unlike: "Remove your like",
      likes: (n: number) => (n === 1 ? "1 like" : `${n} likes`),
      likeFailed: "Couldn't save your like. Please try again.",
      doubleTap: "Double-tap the photo to like it",
    },
    errors: {
      notApproved: "Your account needs to be approved before you can share.",
      noEvent: "That event doesn't exist.",
      check: "Please check your files.",
      uploadWrong: "Something went wrong with the upload. Please try again.",
      closed: "This event isn't taking photos and videos right now.",
      duplicate: "These files were already shared.",
      saveFailed: "We couldn't save your files. Please try again.",
      chooseOne: "Choose at least one photo or video.",
      batch: (n: number) => `Share up to ${n} at a time.`,
      captionLong: (n: number) => `Captions can be up to ${n} characters.`,
    },
  },
  bn: {
    list: {
      title: "পিকনিক ও স্মৃতি",
      intro: "প্রতি বছরের পিকনিক, আর পরিবারের সবার শেয়ার করা ছবি ও ভিডিও।",
      none: "এখনও কোনো পিকনিক যোগ করা হয়নি। অ্যাডমিন প্যানেল থেকে একজন অ্যাডমিন যোগ করতে পারেন।",
      shared: (n: number) => `${bnNum(n)}টি স্মৃতি শেয়ার করা হয়েছে`,
      noPhotos: "এখনও কোনো ছবি নেই",
    },
    status: { ongoing: "এখন চলছে", upcoming: "আসন্ন" },
    page: {
      back: "← সব পিকনিক",
      membersOnly: "আমাদের পিকনিকের ছবি ও ভিডিও শুধু পরিবারের সদস্যদের জন্য।",
      logInToSee: "দেখতে লগ ইন করুন",
      join: "পরিবারের সাইটে যোগ দিন",
      notYet: "পিকনিক শুরু হলে এখানে ছবি ও ভিডিও শেয়ার করতে পারবেন।",
      closed:
        "এই পিকনিকে এখন নতুন ছবি বা ভিডিও নেওয়া হচ্ছে না। যোগ করার মতো কিছু থাকলে একজন অ্যাডমিনকে জানান।",
      memories: "স্মৃতি",
      loadError: "ছবিগুলো আনা যায়নি। অনুগ্রহ করে পাতাটি আবার লোড করুন।",
      showMore: "আরও দেখুন",
      empty: "এখনও কোনো ছবি বা ভিডিও নেই।",
      yourUploads: "আপনার আপলোড",
      yourUploadsHint: "অনুমোদনের আগে এগুলো শুধু আপনি ও অ্যাডমিনরা দেখতে পাবেন।",
      pending: "অনুমোদনের অপেক্ষায়",
      rejected: "অনুমোদিত হয়নি",
    },
    share: {
      title: "আপনার ছবি ও ভিডিও শেয়ার করুন",
      intro: (img: number, vid: number) =>
        `পরিবারের সবাই দেখার আগে একজন অ্যাডমিন সবকিছু দেখে নেন। ছবি সর্বোচ্চ ${bnNum(img)} MB, ভিডিও সর্বোচ্চ ${bnNum(vid)} MB।`,
      drag: "ছবি ও ভিডিও এখানে টেনে আনুন, অথবা",
      choose: "ফাইল বেছে নিন",
      chooseLabel: "ছবি ও ভিডিও বেছে নিন",
      tooMany: (n: number) =>
        `একবারে সর্বোচ্চ ${bnNum(n)}টি শেয়ার করা যায়। এগুলো পাঠিয়ে তারপর আরও যোগ করুন।`,
      caption: "ক্যাপশন (ঐচ্ছিক)",
      captionFor: (name: string) => `${name}-এর ক্যাপশন`,
      send: (n: number) => `${bnNum(n)}টি অনুমোদনের জন্য পাঠান`,
      clearAll: "সব সরান",
      uploading: (i: number, n: number) =>
        `${bnNum(n)}টির মধ্যে ${bnNum(i)}টি আপলোড হচ্ছে…`,
      preparing: "ছবি প্রস্তুত হচ্ছে…",
      saving: "সংরক্ষণ হচ্ছে…",
      uploadFailed: (name: string, why: string) =>
        `“${name}” আপলোড হয়নি (${why})। কিছুই পাঠানো হয়নি; আবার চেষ্টা করুন।`,
      thanks: (n: number) =>
        `ধন্যবাদ! ${n === 1 ? "আপনার ফাইলটি" : `${bnNum(n)}টি ফাইল`} পাঠানো হয়েছে। একজন অ্যাডমিন অনুমোদন করলে এখানে দেখা যাবে।`,
      photo: "ছবি",
    },
    files: {
      type: (name: string) =>
        `“${name}” এমন ছবি বা ভিডিও নয় যা দেখানো যায় (JPG, PNG, WebP, HEIC, MP4, MOV বা WebM ব্যবহার করুন)।`,
      size: (name: string, kind: "image" | "video", limit: number) =>
        `“${name}” অনেক বড়। ${kind === "image" ? "ছবি" : "ভিডিও"} ${bnNum(limit)} MB-এর কম হতে হবে।`,
      empty: (name: string) => `“${name}” ফাইলটি খালি।`,
    },
    viewer: {
      open: (video: boolean, caption: string | null) =>
        `${video ? "ভিডিও" : "ছবি"} খুলুন${caption ? `: ${caption}` : ""}`,
      label: "ছবি দেখা",
      openOriginal: "মূল ফাইল খুলুন",
      previous: "আগেরটি",
      next: "পরেরটি",
      sharedBy: (name: string) => `শেয়ার করেছেন ${name}`,
      like: "ভালো লেগেছে",
      unlike: "ভালো লাগা সরান",
      likes: (n: number) => `${n.toLocaleString("bn-BD")} জনের ভালো লেগেছে`,
      likeFailed: "আপনার ভালো লাগা সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।",
      doubleTap: "ভালো লাগলে ছবিতে দুবার ট্যাপ করুন",
    },
    errors: {
      notApproved: "শেয়ার করার আগে আপনার অ্যাকাউন্ট অনুমোদিত হতে হবে।",
      noEvent: "এই পিকনিকটি পাওয়া যায়নি।",
      check: "অনুগ্রহ করে ফাইলগুলো আবার দেখুন।",
      uploadWrong: "আপলোডে কোনো সমস্যা হয়েছে। আবার চেষ্টা করুন।",
      closed: "এই পিকনিকে এখন ছবি বা ভিডিও নেওয়া হচ্ছে না।",
      duplicate: "এই ফাইলগুলো আগেই শেয়ার করা হয়েছে।",
      saveFailed: "ফাইলগুলো সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।",
      chooseOne: "অন্তত একটি ছবি বা ভিডিও বেছে নিন।",
      batch: (n: number) => `একবারে সর্বোচ্চ ${bnNum(n)}টি শেয়ার করুন।`,
      captionLong: (n: number) => `ক্যাপশন সর্বোচ্চ ${bnNum(n)} অক্ষরের হতে পারে।`,
    },
  },
});
